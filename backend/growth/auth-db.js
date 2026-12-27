import pg from "pg";
// Authentication credentials are deliberately separate from marketplace and delivery credentials.
if (
  !["development", "test"].includes(process.env.NODE_ENV) ||
  process.env.PGDATABASE !== "growth" ||
  !process.env.PGHOST ||
  process.env.DATABASE_URL ||
  process.env.PGSERVICE
)
  throw Error("Isolated PG settings required");
export const authPool = new pg.Pool({
  user: "growth_auth",
  password: process.env.GROWTH_AUTH_PASSWORD || "",
  options: "-c search_path=growth",
  connectionTimeoutMillis: 4000,
  statement_timeout: 10000,
  max: 5,
});
export async function assertAuthRole() {
  const {
    rows: [role],
  } = await authPool.query(
    "select current_user,rolsuper,rolbypassrls from pg_roles where rolname=current_user",
  );
  if (role.current_user !== "growth_auth" || role.rolsuper || role.rolbypassrls)
    throw Error("Restricted growth_auth required");
}
