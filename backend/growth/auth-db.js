import pg from "pg";
import { databaseConfig } from "./runtime.js";
// Authentication credentials are deliberately separate from marketplace and delivery credentials.
export const authPool = new pg.Pool(databaseConfig("growth_auth", { password: process.env.GROWTH_AUTH_PASSWORD }));
export async function assertAuthRole() {
  const {
    rows: [role],
  } = await authPool.query(
    "select current_user,rolsuper,rolbypassrls from pg_roles where rolname=current_user",
  );
  if (role.current_user !== "growth_auth" || role.rolsuper || role.rolbypassrls)
    throw Error("Restricted growth_auth required");
}
