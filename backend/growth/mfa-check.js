import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { verifyFactor, manageFactor, provisionFactor } from "./mfa.js";
import { code, currentStep } from "./totp.js";

process.env.GROWTH_MFA_SECRET = randomBytes(32).toString("hex");
const check = (ok, status = 400) => {
  if (!ok) throw Object.assign(Error("denied"), { status });
};
const password = "synthetic-long-password";
function decode(secret) {
  let bits = 0,
    value = 0;
  const bytes = [];
  for (const c of secret) {
    value = (value << 5) | "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}
async function fixture(role = "owner") {
  const me = {
    id: 7,
    org: 3,
    role,
    email: "synthetic@example.test",
    hash: await bcrypt.hash(password, 4),
  };
  let factor,
    revoked = 0;
  const events = [];
  const one = async (sql, id, value, recovery) => {
    assert.equal(id, me.id);
    if (sql.includes("from members")) return me;
    if (sql.startsWith("select secret is"))
      return (
        factor && {
          enabled: !!factor.secret,
          pending: !!factor.pending && factor.pending_expires > Date.now(),
        }
      );
    if (sql.startsWith("select pending"))
      return factor?.pending && factor.pending_expires > Date.now()
        ? { pending: factor.pending }
        : undefined;
    if (sql.startsWith("select *")) return factor;
    if (sql.startsWith("insert into mfa_factors(member,pending")) {
      factor = {
        step: -1,
        recovery: [],
        ...factor,
        pending: value,
        pending_expires: Date.now() + 600000,
      };
      return { member: id };
    }
    if (sql.startsWith("insert into mfa_factors(member,secret")) {
      factor = { secret: value, step: -1, recovery: [] };
      return { member: id };
    }
    if (sql.includes("recovery=array_remove")) {
      if (!factor.recovery.includes(value)) return;
      factor.recovery = factor.recovery.filter((v) => v !== value);
      return { member: id };
    }
    if (sql.includes("set step=$2")) {
      if (factor.step >= value) return;
      factor.step = value;
      return { member: id };
    }
    if (sql.includes("set secret=pending")) {
      if (factor.pending_expires <= Date.now()) return;
      Object.assign(factor, {
        secret: factor.pending,
        pending: null,
        pending_expires: null,
        step: value,
        recovery,
      });
      return { member: id };
    }
    throw Error(`Unhandled SQL: ${sql}`);
  };
  const rows = async (sql, ...args) => {
    if (sql.startsWith("delete from sessions")) revoked++;
    else if (sql.startsWith("delete from mfa_factors")) factor = undefined;
    else if (sql.startsWith("insert into events"))
      events.push(sql.match(/'mfa_\w+'/)[0]);
    else throw Error(`Unhandled SQL: ${sql}`);
    return [];
  };
  return {
    me,
    one,
    rows,
    events,
    get factor() {
      return factor;
    },
    get revoked() {
      return revoked;
    },
    manage(action, body = {}) {
      return manageFactor({ action, body, me, one, rows, check });
    },
  };
}
test("missing factors allow ordinary accounts and deny both platform roles", async () => {
  for (const role of ["owner", "buyer", "sales", "admin", "ads"]) {
    const f = await fixture(role);
    assert.deepEqual(await f.manage("mfa_status"), {
      enabled: false,
      pending: false,
      required: ["admin", "ads"].includes(role),
    });
    const result = verifyFactor(f.me, {}, check, f.one);
    if (["admin", "ads"].includes(role))
      await assert.rejects(result, { status: 401 });
    else await result;
  }
});
test("password recheck, enrollment proof, persistent replay, one-use recovery and disable", async () => {
  const f = await fixture();
  await assert.rejects(f.manage("mfa_start", { password: "wrong" }), {
    status: 401,
  });
  assert.equal(f.factor, undefined);
  const start = await f.manage("mfa_start", { password });
  assert.match(start.secret, /^[A-Z2-7]{32}$/);
  assert.equal(new URL(start.uri).searchParams.get("secret"), start.secret);
  assert.equal(f.factor.pending.length, 48);
  assert.equal(f.factor.pending.includes(decode(start.secret)), false);
  await assert.rejects(f.manage("mfa_enable", { password, otp: "invalid" }), {
    status: 401,
  });
  const otp = code(decode(start.secret), currentStep());
  const enabled = await f.manage("mfa_enable", { password, otp });
  assert.equal(f.revoked, 1);
  assert.equal(enabled.recoveryCodes.length, 10);
  assert.ok(
    f.factor.recovery.every(
      (v) => /^[a-f0-9]{64}$/.test(v) && !enabled.recoveryCodes.includes(v),
    ),
  );
  await assert.rejects(verifyFactor(f.me, { otp }, check, f.one), {
    status: 401,
  });
  await assert.rejects(verifyFactor(f.me, {}, check, f.one), { status: 401 });
  const recoveryCode = enabled.recoveryCodes[0];
  await verifyFactor(f.me, { recoveryCode }, check, f.one);
  await assert.rejects(verifyFactor(f.me, { recoveryCode }, check, f.one), {
    status: 401,
  });
  await assert.rejects(f.manage("mfa_start", { password }), { status: 401 });
  await assert.rejects(
    f.manage("mfa_disable", {
      password: "wrong",
      recoveryCode: enabled.recoveryCodes[1],
    }),
    { status: 401 },
  );
  assert.equal(f.factor.recovery.length, 9);
  await f.manage("mfa_disable", {
    password,
    recoveryCode: enabled.recoveryCodes[1],
  });
  assert.equal(f.revoked, 2);
  assert.deepEqual(f.events, ["'mfa_start'", "'mfa_enable'", "'mfa_disable'"]);
  assert.equal(f.factor, undefined);
});
test("expired pending proof fails and independent provisioning persists random secrets", async () => {
  const f = await fixture(),
    g = await fixture("admin");
  const start = await f.manage("mfa_start", { password });
  f.factor.pending_expires = Date.now() - 1;
  await assert.rejects(
    f.manage("mfa_enable", {
      password,
      otp: code(decode(start.secret), currentStep()),
    }),
    { status: 401 },
  );
  const a = await provisionFactor(f.one, f.me),
    b = await provisionFactor(g.one, g.me);
  assert.notEqual(a.secret, b.secret);
  assert.deepEqual(await provisionFactor(f.one, f.me), a);
  const otp = code(decode(b.secret), currentStep());
  await assert.rejects(g.manage("mfa_disable", { password, otp }), {
    status: 403,
  });
  await verifyFactor(g.me, { otp }, check, g.one);
  await assert.rejects(verifyFactor(g.me, { otp }, check, g.one), {
    status: 401,
  });
  // Account identity is authenticated as AES-GCM associated data.
  await assert.rejects(
    verifyFactor({ ...g.me, id: 8 }, {}, check, async () => g.factor),
  );
});
test("platform rotation retains old factor until proof and revokes old factor and recovery codes", async () => {
  const f = await fixture("admin");
  const first = await f.manage("mfa_start", { password });
  const firstProof = code(decode(first.secret), currentStep());
  const old = await f.manage("mfa_enable", { password, otp: firstProof });
  // Persisted replay also applies to starting replacement enrollment.
  await assert.rejects(f.manage("mfa_start", { password, otp: firstProof }), {
    status: 401,
  });
  const replacement = await f.manage("mfa_start", {
    password,
    recoveryCode: old.recoveryCodes[0],
  });
  assert.notEqual(first.secret, replacement.secret);
  assert.deepEqual(await f.manage("mfa_status"), {
    enabled: true,
    pending: true,
    required: true,
  });
  await verifyFactor(
    f.me,
    { recoveryCode: old.recoveryCodes[1] },
    check,
    f.one,
  );
  // A changed password invalidates the previous password even during pending enrollment.
  f.me.hash = await bcrypt.hash("a-new-synthetic-password", 4);
  const otp = code(decode(replacement.secret), currentStep());
  await assert.rejects(f.manage("mfa_enable", { password, otp }), {
    status: 401,
  });
  await f.manage("mfa_enable", { password: "a-new-synthetic-password", otp });
  await assert.rejects(
    verifyFactor(f.me, { recoveryCode: old.recoveryCodes[2] }, check, f.one),
    { status: 401 },
  );
  await assert.rejects(verifyFactor(f.me, { otp: firstProof }, check, f.one), {
    status: 401,
  });
  assert.equal(f.revoked, 2);
  assert.deepEqual(await f.manage("mfa_status"), {
    enabled: true,
    pending: false,
    required: true,
  });
});
