import pg from "pg";
if (
  !["development", "test"].includes(process.env.NODE_ENV) ||
  process.env.PGDATABASE !== "growth" ||
  !process.env.PGHOST
)
  throw Error("Use an isolated development or test database named growth");
export const pool = new pg.Pool({
  options: "-c search_path=growth",
  connectionTimeoutMillis: 4000,
});
export { plans } from "./plans.js";
export const effective = "case when ends>now() then plan else 'Free' end";
