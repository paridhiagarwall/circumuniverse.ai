import { createHash, randomBytes, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { mailbox } from "./identity.js";
const hash = (token) => createHash("sha256").update(token).digest("hex");
async function deliver(check, email, purpose, afterCommit, save) {
  const token = randomBytes(32).toString("hex");
  const dir = await mailbox(check);
  await save(hash(token));
  afterCommit(() =>
    writeFile(
      join(dir, randomUUID() + ".json"),
      JSON.stringify({ email, purpose, token }),
      { flag: "wx", mode: 0o600 },
    ),
  );
}
export async function issueConfirmation(check, rows, me, email, afterCommit) {
  await deliver(check, email, "confirm", afterCommit, (digest) =>
    rows(
      `insert into confirmations(org,member,digest,expires) values($1,$2,$3,now()+interval '30 minutes')
 on conflict(org) do update set digest=excluded.digest,expires=excluded.expires`,
      me.org,
      me.id,
      digest,
    ),
  );
}
export async function team({
  action,
  body,
  me,
  one,
  rows,
  event,
  context,
  check,
  allow,
  conflict,
  str,
  id,
  afterCommit,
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
      return issueConfirmation(check, rows, me, me.email, afterCommit);
    }
    conflict(
      await one(
        "delete from confirmations where org=$1 and digest=$2 and expires>clock_timestamp() returning org",
        me.org,
        hash(str("token", 64)),
      ),
    );
    await rows("update reviews set confirmed=now() where org=$1", me.org);
    return event("contact_confirmed", me.org);
  }
  allow(me.role === "owner" && me.status === "verified");
  if (action === "revoke") {
    allow((await one("select revoke_sales($1) ok", id())).ok);
    return event("invite_revoked", id());
  }
  check(action === "invite");
  const email = str("email", 180).toLowerCase();
  check(/^\S+@\S+\.\S+$/.test(email) && email !== me.email);
  conflict(
    !(await one(
      "select id from invitations where org=$1 and email=$2 and revoked is null and (accepted is not null or expires>now())",
      me.org,
      email,
    )),
  );
  await deliver(check, email, "invite", afterCommit, async (digest) => {
    const invitation = await one(
      "insert into invitations(org,email,digest,expires) values($1,$2,$3,now()+interval '1 day') returning id",
      me.org,
      email,
      digest,
    );
    await event("sales_invited", invitation.id);
  });
}
