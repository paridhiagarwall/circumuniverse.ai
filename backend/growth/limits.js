import { createHash, createHmac, timingSafeEqual } from "node:crypto";
// express-rate-limit store on PostgreSQL. Memory counters reset on every new function instance.
export class SharedLimit {
  localKeys = false;
  constructor(pool, name) {
    // The library reads this to see that two limits on one request are separate.
    this.prefix = name;
    Object.assign(this, { pool, name });
  }
  init({ windowMs }) {
    this.seconds = Math.round(windowMs / 1000);
  }
  async increment(key) {
    const hashed = createHash("sha256").update(this.name + ":" + key).digest("hex");
    const { rows: [row] } = await this.pool.query("select * from hit_limit($1,$2)", [hashed, this.seconds]);
    return { totalHits: row.hits, resetTime: row.reset };
  }
  async decrement() {}
  async resetKey() {}
}
const keyOf = (...parts) => createHash("sha256").update(parts.join(":")).digest("hex");
// Counts one use in a fixed window. The caller's transaction carries the count, so refused work does not add to it.
export async function within(rows, name, who, max, seconds) {
  const [{ hits }] = await rows("select hits from hit_limit($1,$2)", keyOf(name, seconds, who), seconds);
  return hits <= max;
}
// Messages that the recipient did not ask for share one limit, whatever sends them. Recovery has its own, so nobody can use up
// the owner's way back in. An organization has a limit too.
export async function mailAllowed(rows, to, kind, org) {
  if (kind === "recover") return within(rows, "mail-recover", to, 6, 3600);
  const results = [await within(rows, "mail", to, 2, 3600), await within(rows, "mail", to, 5, 86400)];
  if (org) results.push(await within(rows, "mail-org", org, 30, 3600), await within(rows, "mail-org", org, 100, 86400));
  return results.every(Boolean);
}
export const mailLimit = "This address got several messages already. Try again in one hour.";
// Failed sign-ins of one account. A browser that signed in to the account before has its own count, so a stranger who guesses
// passwords cannot keep the owner out there. The cookie holds no session and opens nothing.
export const signin = {
  tries: 10,
  seconds: 300,
  device: (member) => `${member}.` + createHmac("sha256", Buffer.from(process.env.GROWTH_MFA_SECRET, "hex")).update("growth:device:v1:" + member).digest("hex"),
  confirmation: (value) => keyOf("confirm", value),
  async bucket(one, email, cookie = "") {
    const member = await one("select id from members where email=$1", email), known = member ? signin.device(member.id) : "0." + "0".repeat(64);
    const same = cookie.length === known.length && timingSafeEqual(Buffer.from(cookie), Buffer.from(known));
    return keyOf("signin", member && same ? cookie : email);
  },
};
