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
export const plans = { Free: [0, 2], Pro: [1499, 20], Scale: [3999, 100] };
export const effective = "case when ends>now() then plan else 'Free' end";
