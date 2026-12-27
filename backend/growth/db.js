import pg from "pg";
import { databaseConfig, stage } from "./runtime.js";
// Locally PGUSER picks the identity, so the seed script and the server share this module.
const role = stage() === "local" ? undefined : "growth_runtime";
export const pool = new pg.Pool(databaseConfig(role, { password: role ? process.env.GROWTH_RUNTIME_PASSWORD : process.env.PGPASSWORD, max: 10 }));
export { plans } from "./plans.js";
export const effective = "plan_now(o.plan,o.ends,o.grace_until)";
