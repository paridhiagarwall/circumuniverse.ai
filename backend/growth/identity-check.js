import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { recovery } from "./identity.js";

const check = (ok, status = 400) => {
  if (!ok) throw Object.assign(Error("denied"), { status });
};
const me = { id: 7, email: "admin@example.test", role: "admin" };
test("private local recovery replaces tokens and revokes sessions", async () => {
  process.env.NODE_ENV = "test";
  let stored, passwordHash, revoked;
  const rows = async (sql, id, hash) => {
    assert.equal(id, me.id);
    if (sql.startsWith("insert into password_resets")) stored = hash;
    else {
      assert.match(sql, /delete from sessions where member=/);
      revoked = id;
    }
  };
  const one = async (sql, a, b) => {
    if (sql.startsWith("select member")) return;
    if (sql.startsWith("select id")) return a === me.email ? me : undefined;
    if (sql.startsWith("select m.id")) {
      assert.match(sql, /expires>clock_timestamp\(\) for update of m/);
      return a === stored ? me : undefined;
    }
    if (sql.startsWith("delete")) {
      assert.match(sql, /expires>clock_timestamp\(\) returning member/);
      if (a !== me.id || b !== stored) return;
      stored = undefined;
      return { member: a };
    }
    assert.match(sql, /update members set hash=/);
    assert.equal(b, me.id);
    passwordHash = a;
    return me;
  };
  const run = (action, body) =>
    recovery({
      action,
      body,
      one,
      rows,
      check,
      str: (key) => body[key],
      send: async (_rows, message) =>
        writeFile(
          join(
            process.env.GROWTH_MAILBOX,
            randomBytes(16).toString("hex") + ".json",
          ),
          JSON.stringify(message),
          { mode: 0o600 },
        ),
    });
  const request = () => run("recover", { email: me.email });
  delete process.env.GROWTH_MAILBOX;
  await assert.rejects(request(), { status: 503 });
  const dir = await mkdtemp(join(tmpdir(), "growth-identity-"));
  process.env.GROWTH_MAILBOX = dir;
  assert.equal(
    await run("recover", { email: "unknown@example.test" }),
    undefined,
  );
  assert.deepEqual(await readdir(dir), []);
  const issued = [];
  for (let i = 0; i < 2; i++) {
    assert.equal(await request(), undefined);
    const file = (await readdir(dir)).find((name) => !issued.includes(name));
    issued.push(file);
    const path = join(dir, file);
    assert.equal((await stat(path)).mode & 0o777, 0o600);
    const mail = JSON.parse(await readFile(path, "utf8"));
    assert.equal(mail.email, me.email);
    assert.equal(createHash("sha256").update(mail.token).digest("hex"), stored);
  }
  const [old, current] = await Promise.all(
    issued.map(
      async (name) => JSON.parse(await readFile(join(dir, name), "utf8")).token,
    ),
  );
  const password = "synthetic fixture only";
  const reset = (token) => run("reset", { token, password });
  await assert.rejects(reset(old), { status: 400 });
  await assert.rejects(
    run("reset", { token: current, password: "短".repeat(25) }),
    { status: 400 },
  );
  assert.equal(revoked, undefined);
  await reset(current);
  assert.equal(revoked, me.id);
  assert.ok(await bcrypt.compare(password, passwordHash));
  await assert.rejects(reset(current), { status: 400 });
});
