import { createHash, randomBytes } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, sep } from "node:path";
import bcrypt from "bcryptjs";
import { enqueue } from "./outbox.js";
import { approved, stage } from "./runtime.js";

export { otp } from "./totp.js";
export async function mailbox(check) {
  const dir = process.env.GROWTH_MAILBOX;
  const unavailable = () => check(false, 503, "Recovery unavailable");
  if (approved() && stage() === "preview") return process.env.GROWTH_EMAIL_MODE === "smtp_test" ? null : unavailable();
  if (
    !dir ||
    !isAbsolute(dir) ||
    !["test", "development"].includes(process.env.NODE_ENV)
  )
    return unavailable();
  try {
    const target = await realpath(dir);
    const roots = await Promise.all(
      [tmpdir(), "/tmp"].map((root) => realpath(root)),
    );
    const stat = await lstat(dir);
    if (
      roots.some((root) => target.startsWith(root + sep)) &&
      stat.isDirectory() &&
      stat.uid === process.getuid() &&
      (stat.mode & 0o777) === 0o700
    )
      return target;
  } catch {
    // Never disclose filesystem details.
  }
  return unavailable();
}

const digest = (token) => createHash("sha256").update(token).digest("hex");

// Run inside the caller's transaction. Lock the member before changing reset state.
export async function recovery({
  action,
  body,
  one,
  rows,
  check,
  str,
  send = enqueue,
  // The limit for this address. Over it, the last token that arrived stays valid.
  allowed = async () => true,
}) {
  if (action === "recover") {
    const email = str("email", 180).toLowerCase();
    check(/^\S+@\S+\.\S+$/.test(email));
    await mailbox(check);
    const member = await one(
      "select id from members where email=$1 and not disabled for update",
      email,
    );
    // A disabled member gets the same answer as an unknown address.
    if (!member) return;
    if (
      await one(
        "select member from password_resets where member=$1 and expires>clock_timestamp()+interval '14 minutes'",
        member.id,
      )
    )
      return;
    if (!(await allowed(email))) return;
    const token = randomBytes(32).toString("hex");
    await rows(
      `insert into password_resets(member,digest,expires)
       values($1,$2,clock_timestamp()+interval '15 minutes')
       on conflict(member) do update set digest=excluded.digest, expires=excluded.expires`,
      member.id,
      digest(token),
    );
    await send(rows, { email, token }, { email });
    return;
  }

  check(action === "reset");
  const { password, token } = body;
  check(
    typeof password === "string" &&
      password.length >= 12 &&
      Buffer.byteLength(password) <= 72,
  );
  const valid = (ok) => check(ok, 400, "Invalid or expired reset token");
  valid(typeof token === "string" && /^[0-9a-f]{64}$/.test(token));
  const hash = digest(token);
  const member = await one(
    `select m.id from members m join password_resets r on r.member=m.id
     where r.digest=$1 and r.expires>clock_timestamp() for update of m`,
    hash,
  );
  valid(member);
  valid(
    await one(
      `delete from password_resets where member=$1 and digest=$2
     and expires>clock_timestamp() returning member`,
      member.id,
      hash,
    ),
  );
  const updated = await one(
    "update members set hash=$1 where id=$2 returning id",
    await bcrypt.hash(password, 11),
    member.id,
  );
  check(updated, 503, "Recovery unavailable");
  await rows("delete from sessions where member=$1", member.id);
}
