import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  chmod,
  readFile,
  readdir,
  rm,
  utimes,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { enqueue, deliverPending } from "./outbox.js";
import { startCapture } from "./smtp-capture.mjs";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

test("private durable outbox: encryption, rollback boundary, retries, replay and expiry", async () => {
  const saved = { ...process.env };
  const dir = await mkdtemp(join(tmpdir(), "growth-outbox-"));
  await chmod(dir, 0o700);
  Object.assign(process.env, {
    NODE_ENV: "test",
    GROWTH_EMAIL_MODE: "local",
    GROWTH_MAILBOX: dir,
    GROWTH_MFA_SECRET: "ab".repeat(32),
  });
  try {
    let row;
    const capture = async (
      _sql,
      id,
      member,
      recovery_email,
      nonce,
      ciphertext,
      tag,
    ) => {
      row = {
        id,
        member,
        recovery_email,
        nonce,
        ciphertext,
        tag,
        expires: new Date(Date.now() + 86400000),
        attempts: 0,
      };
    };
    const message = {
      email: "synthetic@example.test",
      token: "PRIVATE-SYNTHETIC-TOKEN",
      purpose: "confirm",
    };
    assert.equal(await enqueue(capture, message, { member: 7 }), undefined);
    assert.ok(!row.ciphertext.includes(Buffer.from(message.token)));
    assert.deepEqual(await readdir(dir), []);
    await assert.rejects(
      enqueue(
        async () => {
          throw Error("rollback");
        },
        message,
        { member: 7 },
      ),
      /rollback/,
    );
    assert.deepEqual(await readdir(dir), []);
    await assert.rejects(
      enqueue(capture, message, { member: 7, email: message.email }),
      /scope/,
    );
    const queries = [];
    let selected = [row];
    let failCommit = false;
    const pool = {
      connect: async () => ({
        query: async (sql, args) => {
          queries.push([sql, args]);
          if (sql.startsWith("select current_user"))
            return { rows: [{ role: "growth_delivery" }] };
          if (sql.startsWith("select *")) return { rows: selected };
          if (sql === "commit" && failCommit)
            throw Error("simulated crash before commit");
          return { rows: [] };
        },
        release() {},
      }),
    };
    failCommit = true;
    await assert.rejects(deliverPending(pool), /simulated crash/);
    failCommit = false;
    assert.deepEqual(await deliverPending(pool), { delivered: 1, failed: 0 });
    const files = await readdir(dir);
    assert.deepEqual(files, [`outbox-${row.id}.json`]);
    const delivered=JSON.parse(await readFile(join(dir,files[0]),"utf8"));
    assert.ok(Date.parse(delivered.expiresAt)>Date.now());
    assert.ok(Date.parse(delivered.expiresAt)<=Date.now()+30*60000);
    delete delivered.expiresAt;
    assert.deepEqual(delivered,message);
    assert.ok(
      queries.some(([sql]) =>
        sql.startsWith("delete from growth.outbox where id="),
      ),
    );
    // Authentication failure retains encrypted payload and schedules a bounded retry.
    row.tag = Buffer.alloc(16);
    assert.deepEqual(await deliverPending(pool), { delivered: 0, failed: 1 });
    assert.ok(queries.some(([sql]) => sql.includes("attempts=attempts+1")));
    assert.ok(
      queries.some(
        ([sql, args]) => sql.includes("skip locked") && args[0] === 5,
      ),
    );
    selected = [];
    const old = new Date(Date.now() - 86401000);
    await utimes(join(dir, files[0]), old, old);
    await deliverPending(pool);
    assert.deepEqual(await readdir(dir), []);
    await chmod(dir, 0o755);
    await assert.rejects(
      enqueue(capture, message, { email: message.email }),
      /mailbox/,
    );
  } finally {
    process.env = saved;
    await rm(dir, { recursive: true, force: true });
  }
});

test("worker defaults to one shot, reports generic failures, and closes pool", async () => {
  const { runWorker } = await import("./outbox-worker.js");
  let ended = 0;
  const output = [];
  const pool = {
    end: async () => {
      ended++;
    },
  };
  assert.equal(
    await runWorker({
      pool,
      deliver: async () => ({ delivered: 2, failed: 1, token: "HIDDEN" }),
      report: (line) => output.push(line),
    }),
    true,
  );
  assert.deepEqual(output, ['{"delivered":2,"failed":1}']);
  assert.equal(
    await runWorker({
      pool,
      deliver: async () => {
        throw Error("PRIVATE-TOKEN");
      },
      reportError: (line) => output.push(line),
    }),
    false,
  );
  assert.equal(output.at(-1), "Local outbox delivery failed");
  assert.equal(ended, 2);
});

test("watch waits 500ms, retries failures, and gracefully finishes an active batch", async () => {
  const { runWorker } = await import("./outbox-worker.js");
  const controller = new AbortController();
  let calls = 0;
  let pauses = 0;
  let ended = false;
  const output = [];
  const ok = await runWorker({
    pool: {
      end: async () => {
        ended = true;
      },
    },
    watch: true,
    signal: controller.signal,
    report: (line) => output.push(line),
    reportError: (line) => output.push(line),
    deliver: async () => {
      calls++;
      if (calls === 1) throw Error("PRIVATE-TOKEN");
      controller.abort();
      assert.equal(ended, false);
      return { delivered: 1, failed: 0 };
    },
    pause: async (ms) => {
      assert.equal(ms, 500);
      pauses++;
    },
  });
  assert.equal(ok, true);
  assert.equal(calls, 2);
  assert.equal(pauses, 1);
  assert.equal(ended, true);
  assert.deepEqual(output, [
    "Local outbox delivery failed",
    '{"delivered":1,"failed":0}',
  ]);
});

test("watch shutdown interrupts an idle wait and closes pool", async () => {
  const { runWorker } = await import("./outbox-worker.js");
  const controller = new AbortController();
  let ended = false;
  await runWorker({
    pool: {
      end: async () => {
        ended = true;
      },
    },
    watch: true,
    signal: controller.signal,
    report() {},
    deliver: async () => ({ delivered: 0, failed: 0 }),
    pause: async (_ms, _value, { signal }) => {
      controller.abort();
      assert.equal(signal.aborted, true);
      throw Error("Aborted");
    },
  });
  assert.equal(ended, true);
});

// Transaction-shaped fake: enqueue stores real ciphertext and delivery reads it.
function mockDb() {
  const db = { row: undefined, queries: [], failCommit: false };
  db.capture = async (_sql, id, member, recovery_email, nonce, ciphertext, tag) => {
    db.row = { id, member, recovery_email, nonce, ciphertext, tag,
      expires: new Date(Date.now() + 86400000), attempts: 0 };
  };
  db.pool = { connect: async () => ({
    query: async (sql, args) => {
      db.queries.push([sql, args]);
      if (sql.startsWith("select current_user")) return { rows: [{ role: "growth_delivery" }] };
      if (sql.startsWith("select *")) return { rows: db.row ? [db.row] : [] };
      if (sql === "commit" && db.failCommit) throw Error("simulated crash before commit");
      return { rows: [] };
    },
    release() {},
  }) };
  return db;
}

// Construct a valid authenticated pre-upgrade fixture, without weakening crypto.
function removeLegacyExpiry(row) {
  const domain = "growth:private-local-outbox:v1";
  const key = hkdfSync("sha256", Buffer.from(process.env.GROWTH_MFA_SECRET, "hex"),
    Buffer.from(domain), Buffer.from("aes-256-gcm"), 32);
  const aad = Buffer.from(JSON.stringify([domain, row.id, row.member ?? null, row.recovery_email ?? null]));
  const decipher = createDecipheriv("aes-256-gcm", key, row.nonce);
  decipher.setAAD(aad);
  decipher.setAuthTag(row.tag);
  const message = JSON.parse(Buffer.concat([decipher.update(row.ciphertext), decipher.final()]));
  delete message.expiresAt;
  row.nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, row.nonce);
  cipher.setAAD(aad);
  row.ciphertext = Buffer.concat([cipher.update(JSON.stringify(message)), cipher.final()]);
  row.tag = cipher.getAuthTag();
}

test("SMTP outbox: real enqueue and delivery, stable accepted ID, expiry and legacy denial", async () => {
  const saved = { ...process.env };
  const now = Date.now;
  const dir = await mkdtemp(join(tmpdir(), "growth-outbox-smtp-"));
  let capture;
  try {
    await chmod(dir, 0o700);
    capture = await startCapture({ directory: join(dir, "capture") });
    Object.assign(process.env, {
      NODE_ENV: "test", GROWTH_MAILBOX: dir, GROWTH_MFA_SECRET: "ab".repeat(32),
      GROWTH_EMAIL_MODE: "smtp_capture", SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(capture.port), SMTP_USER: "", SMTP_PASS: "",
      SMTP_FROM: "growth@example.test",
    });
    let connections = 0;
    capture.server.on("connection", () => { connections++; });
    const db = mockDb();
    const message = { email: "synthetic@example.test", token: "ab".repeat(32), purpose: "confirm" };
    await enqueue(db.capture, message, { member: 7 });
    assert.ok(!db.row.ciphertext.includes(Buffer.from(message.token)));
    // Acceptance followed by a transaction failure must retry with the same ID.
    db.failCommit = true;
    await assert.rejects(deliverPending(db.pool), /simulated crash/);
    db.failCommit = false;
    assert.deepEqual(await deliverPending(db.pool), { delivered: 1, failed: 0 });
    const files = await readdir(capture.directory);
    assert.equal(files.length, 2);
    for (const file of files) {
      const raw = await readFile(join(capture.directory, file), "utf8");
      assert.ok(raw.includes(message.token));
      assert.ok(raw.includes(`Message-ID: <growth-${db.row.id}@growth.local>\r\n`));
      assert.ok(raw.includes(`To: ${message.email}\r\n`));
    }
    assert.ok(db.queries.some(([sql, args]) => sql === "delete from growth.outbox where id=$1" && args[0] === db.row.id));
    assert.deepEqual(await readdir(dir), ["capture"]); // No local JSON publication.
    const acceptedConnections = connections;

    // Only payload TTL has expired: database retention remains valid.
    Date.now = () => now() - 31 * 60000;
    try { await enqueue(db.capture, message, { member: 7 }); }
    finally { Date.now = now; }
    db.row.expires = new Date(now() + 86400000);
    db.queries.length = 0;
    assert.deepEqual(await deliverPending(db.pool), { delivered: 0, failed: 0 });
    assert.ok(db.queries.some(([sql, args]) => sql === "delete from growth.outbox where id=$1" && args[0] === db.row.id));
    assert.ok(!db.queries.some(([sql]) => sql.includes("attempts=attempts+1")));
    assert.equal(connections, acceptedConnections);
    assert.deepEqual(await readdir(capture.directory), files);

    await enqueue(db.capture, message, { member: 7 });
    removeLegacyExpiry(db.row);
    db.queries.length = 0;
    assert.deepEqual(await deliverPending(db.pool), { delivered: 0, failed: 1 });
    assert.ok(db.queries.some(([sql, args]) => sql.includes("attempts=attempts+1") && args[0] === db.row.id));
    assert.ok(!db.queries.some(([sql]) => sql === "delete from growth.outbox where id=$1"));
    assert.equal(connections, acceptedConnections);
    assert.deepEqual(await readdir(capture.directory), files);
  } finally {
    Date.now = now;
    process.env = saved;
    try { await capture?.close(); }
    finally { await rm(dir, { recursive: true, force: true }); }
  }
});
