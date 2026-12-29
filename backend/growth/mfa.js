import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import bcrypt from "bcryptjs";
import { code, currentStep } from "./totp.js";

// Every role except the customer roles is a platform role, so a new staff role needs MFA by default.
const platform = (me) => !["owner", "sales", "buyer"].includes(me.role);
const digest = (value) => createHash("sha256").update(value).digest("hex");
function key() {
  const master = process.env.GROWTH_MFA_SECRET;
  if (!/^(?:[a-fA-F0-9]{2}){32,}$/.test(master ?? ""))
    throw Error(
      "Configure GROWTH_MFA_SECRET (at least 32 random bytes in hex)",
    );
  return createHmac("sha256", Buffer.from(master, "hex"))
    .update("growth:mfa:encryption:v1")
    .digest();
}
function seal(secret, member) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(Buffer.from(`growth:mfa:v1:${member}`));
  return Buffer.concat([
    nonce,
    cipher.update(secret),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}
function open(value, member) {
  const bytes = Buffer.from(value);
  const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(`growth:mfa:v1:${member}`));
  cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([
    cipher.update(bytes.subarray(12, -16)),
    cipher.final(),
  ]);
}
function base32(bytes) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0,
    value = 0,
    result = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(value >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}
function matchingStep(secret, otp) {
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp)) return undefined;
  const now = currentStep();
  return [now, now - 1]
    .filter((n) => n >= 0)
    .find((n) =>
      timingSafeEqual(Buffer.from(code(secret, n)), Buffer.from(otp)),
    );
}
const valid = (check, ok) =>
  check(ok, 401, "Invalid or expired authentication factor");

// First sign-in of an invited staff member, or of any member after an approved reset. join_sales and
// run_approval mark the account and set a time limit. After the limit, staff must start again.
// The key comes from the server secret and the random marker, so a refused attempt stores nothing.
// A platform account without this mark stays locked.
async function enroll(me, factor, body, check, one) {
  valid(check, factor?.enroll === true && factor.pending_expires > Date.now());
  const secret = createHmac("sha256", key())
    .update(`growth:mfa:enroll:v1:${me.id}:`)
    .update(factor.pending)
    .digest()
    .subarray(0, 20);
  const step = matchingStep(secret, body.otp);
  check(
    step !== undefined,
    401,
    `Set up your authenticator app. Add this key to the app, then sign in again with the 6-digit code: ${base32(secret)}`,
  );
  valid(
    check,
    await one(
      `update mfa_factors set secret=$2,step=$3,pending=null,pending_expires=null,enroll=false
      where member=$1 and secret is null and enroll and pending_expires>clock_timestamp() returning member`,
      me.id,
      seal(secret, me.id),
      step,
    ),
  );
  await one(
    "insert into events(actor,org,action,target) values($1,$2,'mfa_enable',$1)",
    me.id,
    me.org,
  );
}

// All callbacks must use one growth_auth transaction; never fall back to runtime.
export async function verifyFactor(me, body, check, one) {
  const factor = await one(
    "select * from mfa_factors where member=$1 for update",
    me.id,
  );
  if (!factor?.secret) {
    if (platform(me) || factor?.enroll) await enroll(me, factor, body, check, one);
    return;
  }
  if (
    typeof body.recoveryCode === "string" &&
    /^[a-f0-9]{24}$/.test(body.recoveryCode)
  ) {
    const hash = digest(body.recoveryCode);
    valid(
      check,
      await one(
        `update mfa_factors set recovery=array_remove(recovery,$2)
      where member=$1 and $2=any(recovery) returning member`,
        me.id,
        hash,
      ),
    );
    return;
  }
  const step = matchingStep(open(factor.secret, me.id), body.otp);
  valid(check, step !== undefined);
  valid(
    check,
    await one(
      `update mfa_factors set step=$2 where member=$1
    and step<$2 returning member`,
      me.id,
      step,
    ),
  );
}

export async function manageFactor({ action, body, me, one, rows, check }) {
  check(
    ["mfa_start", "mfa_enable", "mfa_disable", "mfa_status"].includes(action),
  );
  // A member lock serializes first enrollment as well as factor replacement.
  const member = await one(
    "select id,hash,role,email from members where id=$1 and not disabled for update",
    me.id,
  );
  check(member, 401, "Authentication required");
  const actor = { ...me, ...member };
  if (action === "mfa_status") {
    const state = await one(
      `select secret is not null as enabled,
      pending is not null and pending_expires>clock_timestamp() as pending
      from mfa_factors where member=$1`,
      me.id,
    );
    return {
      enabled: state?.enabled ?? false,
      pending: state?.pending ?? false,
      required: platform(actor),
    };
  }
  check(
    typeof body.password === "string" &&
      Buffer.byteLength(body.password) <= 72 &&
      (await bcrypt.compare(body.password, member.hash)),
    401,
    "Invalid password",
  );
  const factor = await one(
    "select * from mfa_factors where member=$1 for update",
    me.id,
  );
  if (action === "mfa_start") {
    if (factor?.secret) await verifyFactor(actor, body, check, one);
    const secret = randomBytes(20);
    await one(
      `insert into mfa_factors(member,pending,pending_expires) values($1,$2,clock_timestamp()+interval '10 minutes')
      on conflict(member) do update set pending=excluded.pending,pending_expires=excluded.pending_expires returning member`,
      me.id,
      seal(secret, me.id),
    );
    if (rows)
      await rows(
        "insert into events(actor,org,action,target) values($1,$2,'mfa_start',$1)",
        me.id,
        me.org,
      );
    const encoded = base32(secret);
    return {
      secret: encoded,
      uri: `otpauth://totp/${encodeURIComponent("CircumUniverse:" + member.email)}?secret=${encoded}&issuer=CircumUniverse&algorithm=SHA1&digits=6&period=30`,
    };
  }
  if (action === "mfa_disable") {
    check(!platform(actor), 403, "Platform accounts must retain MFA");
    valid(check, factor?.secret);
    await verifyFactor(actor, body, check, one);
    await rows("delete from mfa_factors where member=$1", me.id);
  } else {
    const pending = await one(
      `select pending from mfa_factors where member=$1
      and pending_expires>clock_timestamp() and pending is not null`,
      me.id,
    );
    valid(check, pending);
    const step = matchingStep(open(pending.pending, me.id), body.otp);
    valid(check, step !== undefined);
    const recoveryCodes = Array.from({ length: 10 }, () =>
      randomBytes(12).toString("hex"),
    );
    valid(
      check,
      await one(
        `update mfa_factors set secret=pending,pending=null,pending_expires=null,
      step=$2,recovery=$3 where member=$1 and pending_expires>clock_timestamp() returning member`,
        me.id,
        step,
        recoveryCodes.map(digest),
      ),
    );
    await rows("delete from sessions where member=$1", me.id);
    await rows(
      "insert into events(actor,org,action,target) values($1,$2,'mfa_enable',$1)",
      me.id,
      me.org,
    );
    return { recoveryCodes };
  }
  await rows("delete from sessions where member=$1", me.id);
  await rows(
    "insert into events(actor,org,action,target) values($1,$2,'mfa_disable',$1)",
    me.id,
    me.org,
  );
  return { enabled: false, pending: false, required: false };
}

// Bootstrap only: caller writes the returned base32 value to its private demo file.
export async function provisionFactor(one, me) {
  const member = await one(
    "select id from members where id=$1 for update",
    me.id,
  );
  if (!member) throw Error("Unknown MFA member");
  const existing = await one(
    "select * from mfa_factors where member=$1 for update",
    me.id,
  );
  if (existing?.secret) return { secret: base32(open(existing.secret, me.id)) };
  const secret = randomBytes(20);
  await one(
    `insert into mfa_factors(member,secret) values($1,$2)
    on conflict(member) do update set secret=excluded.secret,pending=null,pending_expires=null,step=-1,recovery='{}' returning member`,
    me.id,
    seal(secret, me.id),
  );
  return { secret: base32(secret) };
}
