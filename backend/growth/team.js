import { createHash, randomBytes } from "node:crypto";
import { mailAllowed, mailLimit } from "./limits.js";
import { enqueue } from "./outbox.js";
import bcrypt from "bcryptjs";
const hash = (token) => createHash("sha256").update(token).digest("hex");
// Returns false when the address or the organization reached its limit. Then nothing changes.
async function deliver(email, purpose, me, save, rows) {
  if (!(await mailAllowed(rows, email, purpose, me.org))) return false;
  const token = randomBytes(32).toString("hex");
  await save(hash(token));
  await enqueue(rows, { email, purpose, token }, { member: me.id });
  return true;
}
export async function issueConfirmation(rows, me, email) {
  return deliver(
    email,
    "confirm",
    me,
    (digest) =>
      rows(
        `insert into confirmations(org,member,digest,expires) values($1,$2,$3,now()+interval '30 minutes')
 on conflict(org) do update set digest=excluded.digest,expires=excluded.expires`,
        me.org,
        me.id,
        digest,
      ),
    rows,
  );
}
export async function team({
  action,
  body,
  me,
  one,
  rows,
  event,
  check,
  allow,
  conflict,
  str,
  id,
}) {
  if (action === "join") {
    const digest = hash(str("token", 64));
    const pass = body.password;
    check(
      typeof pass === "string" &&
        pass.length >= 12 &&
        Buffer.byteLength(pass) <= 72,
    );
    conflict(
      (
        await one(
          "select join_sales($1,$2,$3) ok",
          digest,
          str("email", 180).toLowerCase(),
          await bcrypt.hash(pass, 11),
        )
      ).ok,
    );
    return;
  }
  if (action === "confirm" || action === "resend") {
    allow(me.status !== "verified" && ["buyer", "owner"].includes(me.role));
    if (action === "resend") {
      conflict(
        await one(
          "select org from reviews where org=$1 and confirmed is null",
          me.org,
        ),
      );
      return check(await issueConfirmation(rows, me, me.email), 429, mailLimit);
    }
    conflict((await one("select confirm_contact($1) ok", hash(str("token", 64)))).ok);
    return event("contact_confirmed", me.org);
  }
  allow(me.role === "owner" && me.status === "verified");
  if (action === "revoke") {
    allow((await one("select revoke_sales($1) ok", id())).ok);
    return event("invite_revoked", id());
  }
  check(action === "invite");
  const email = str("email", 180).toLowerCase();
  check(/^\S+@\S+\.\S+$/.test(email));
  check(email !== me.email, 400, "This is your own address. Enter the address of a colleague.");
  check(
    !(await one(
      "select id from invitations where org=$1 and email=$2 and revoked is null and (accepted is not null or expires>now())",
      me.org,
      email,
    )),
    409,
    "This colleague has an invitation already. Revoke it before you send another one.",
  );
  const sent = await deliver(
    email,
    "invite",
    me,
    async (digest) => {
      const invitation = await one(
        "insert into invitations(org,email,digest,expires) values($1,$2,$3,now()+interval '1 day') returning id",
        me.org,
        email,
        digest,
      );
      await event("sales_invited", invitation.id);
    },
    rows,
  );
  check(sent, 429, mailLimit);
}
