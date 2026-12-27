import { createHash } from "node:crypto";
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
