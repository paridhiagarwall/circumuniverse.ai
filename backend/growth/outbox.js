import { sendCapturedMail } from "./email.js";
import { approved, stage } from "./runtime.js";
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { constants } from "node:fs";
import { open, link, unlink, lstat, readdir, realpath } from "node:fs/promises";
import { join, isAbsolute, sep } from "node:path";
import { tmpdir } from "node:os";

const DAY = 86400000;
const MAX_ATTEMPTS = 5;
const domain = "growth:private-local-outbox:v1";
function key() {
  const secret = process.env.GROWTH_MFA_SECRET;
  if (!/^(?:[a-fA-F0-9]{2}){32,}$/.test(secret ?? ""))
    throw Error("Configure GROWTH_MFA_SECRET (at least 32 bytes in hex)");
  return hkdfSync(
    "sha256",
    Buffer.from(secret, "hex"),
    Buffer.from(domain),
    Buffer.from("aes-256-gcm"),
    32,
  );
}
function aad(row) {
  return Buffer.from(
    JSON.stringify([
      domain,
      row.id,
      row.member ?? null,
      row.recovery_email ?? null,
    ]),
  );
}
const check = (ok) => {
  if (!ok) throw Error("Private local mailbox unavailable");
};
// Keep the identity validator's rules without importing identity (which enqueues).
async function mailbox(validate) {
  // A hosted preview has no private disk. It sends only to the one configured test inbox.
  if (approved() && stage() === "preview") {
    validate(process.env.GROWTH_EMAIL_MODE === "smtp_test");
    return null;
  }
  const dir = process.env.GROWTH_MAILBOX;
  validate(
    dir &&
      isAbsolute(dir) &&
      ["test", "development"].includes(process.env.NODE_ENV),
  );
  try {
    const target = await realpath(dir);
    const roots = await Promise.all(
      [tmpdir(), "/tmp"].map((root) => realpath(root)),
    );
    const stat = await lstat(dir);
    validate(
      roots.some((root) => target.startsWith(root + sep)) &&
        stat.isDirectory() &&
        stat.uid === process.getuid() &&
        (stat.mode & 0o777) === 0o700,
    );
    return target;
  } catch {
    throw Error("Private local mailbox unavailable");
  }
}

// rows must be the caller's transaction-bound (sql, ...parameters) helper.
// Scope is { member: authenticatedMemberId } or { email: recoveryEmail }.
export async function enqueue(rows, message, recipientScope) {
  await mailbox(check);
  const member = recipientScope?.member ?? null;
  const email = recipientScope?.email ?? null;
  if (!(
    (Number.isSafeInteger(member) && member > 0 && email === null) ||
    (member === null &&
      typeof email === "string" &&
      /^\S+@\S+\.\S+$/.test(email) &&
      email.length <= 180)
  ))
    throw Error("Invalid outbox scope");
  if (!message || typeof message !== "object" || Array.isArray(message))
    throw Error("Invalid outbox message");
  const ttl = ["invite", "exists"].includes(message.purpose) ? DAY : message.purpose === "confirm" ? 30 * 60000 : 15 * 60000;
  const clear = Buffer.from(JSON.stringify({ ...message, expiresAt: new Date(Date.now() + ttl).toISOString() }));
  if (clear.length > 16384) throw Error("Outbox message too large");
  const row = { id: randomUUID(), member, recovery_email: email };
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(aad(row));
  const ciphertext = Buffer.concat([cipher.update(clear), cipher.final()]);
  await rows(
    `insert into growth.outbox(id,member,recovery_email,nonce,ciphertext,tag)
    values($1,$2,$3,$4,$5,$6)`,
    row.id,
    member,
    email,
    nonce,
    ciphertext,
    cipher.getAuthTag(),
  );
  // Deliberately return neither the message nor its token/id.
}

async function publish(dir, row, clear) {
  const dest = join(dir, `outbox-${row.id}.json`);
  const temp = join(dir, `.outbox-${row.id}-${randomUUID()}.tmp`);
  let handle;
  try {
    handle = await open(
      temp,
      constants.O_CREAT |
        constants.O_EXCL |
        constants.O_WRONLY |
        constants.O_NOFOLLOW,
      0o600,
    );
    await handle.writeFile(clear);
    await handle.sync();
    await handle.close();
    handle = undefined;
    // Hard-link publication is atomic and exclusive: never overwrite a prior delivery.
    try {
      await link(temp, dest);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const existing = await open(
        dest,
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      try {
        const stat = await existing.stat();
        if (
          !stat.isFile() ||
          stat.uid !== process.getuid() ||
          (stat.mode & 0o777) !== 0o600 ||
          stat.size !== clear.length ||
          !(await existing.readFile()).equals(clear)
        )
          throw Error("Mailbox delivery collision");
      } finally {
        await existing.close();
      }
    }
    const directory = await open(dir, constants.O_RDONLY);
    try {
      await directory.sync();
    } finally {
      await directory.close();
    }
  } finally {
    if (handle) await handle.close();
    await unlink(temp).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

async function expireFiles(dir) {
  for (const name of await readdir(dir)) {
    if (
      !/^(?:outbox-[0-9a-f-]{36}\.json|\.outbox-[0-9a-f-]{36}-[0-9a-f-]{36}\.tmp)$/.test(
        name,
      )
    )
      continue;
    const path = join(dir, name);
    try {
      const stat = await lstat(path);
      if (
        stat.isFile() &&
        stat.uid === process.getuid() &&
        Date.now() - stat.mtimeMs >= DAY
      )
        await unlink(path);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

// One bounded batch; row locks serialize delivery. SMTP acceptance may repeat after a crash.
export async function deliverPending(pool) {
  const dir = await mailbox(check);
  const mode = process.env.GROWTH_EMAIL_MODE || "local";
  if (!["local", "smtp_capture", "smtp_test"].includes(mode)) throw Error("Invalid delivery mode");
  const encryptionKey = key();
  if (dir) await expireFiles(dir);
  const client = await pool.connect();
  const result = { delivered: 0, failed: 0 };
  try {
    const role = await client.query("select current_user as role");
    if (role.rows[0]?.role !== "growth_delivery")
      throw Error("Worker requires growth_delivery");
    await client.query("begin");
    await client.query(
      "delete from growth.outbox where expires <= clock_timestamp()",
    );
    const pending = await client.query(
      `select * from growth.outbox where attempts < $1
      and next_attempt <= clock_timestamp() and expires > clock_timestamp()
      order by created,id limit 25 for update skip locked`,
      [MAX_ATTEMPTS],
    );
    for (const row of pending.rows) {
      try {
        if (new Date(row.expires).getTime() <= Date.now()) continue;
        const decipher = createDecipheriv(
          "aes-256-gcm",
          encryptionKey,
          row.nonce,
        );
        decipher.setAAD(aad(row));
        decipher.setAuthTag(row.tag);
        const clear = Buffer.concat([
          decipher.update(row.ciphertext),
          decipher.final(),
        ]);
        const message = JSON.parse(clear);
        if (message.expiresAt && (!Number.isFinite(Date.parse(message.expiresAt)) || Date.parse(message.expiresAt) <= Date.now())) {
          await client.query("delete from growth.outbox where id=$1", [row.id]);
          continue;
        }
        if (mode === "local") await publish(await mailbox(check), row, clear);
        else {
          if (!message.expiresAt) throw Error("Legacy email requires a fresh token");
          await sendCapturedMail({ id: row.id, message });
        }
      } catch {
        await client.query(
          `update growth.outbox set attempts=attempts+1,
          next_attempt=clock_timestamp()+least(3600,30*power(2,attempts))*interval '1 second'
          where id=$1`,
          [row.id],
        );
        result.failed++;
        continue;
      }
      await client.query("delete from growth.outbox where id=$1", [row.id]);
      result.delivered++;
    }
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
