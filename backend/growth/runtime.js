// The app runs in two places only: a private local database, or a non-production Vercel preview.
// Commercial production stays refused until RELEASE_READINESS.md is approved.
export function stage(env = process.env) {
  if (!env.VERCEL && ["development", "test"].includes(env.NODE_ENV)) return "local";
  if (env.VERCEL === "1" && env.VERCEL_ENV === "preview" && env.GROWTH_STAGE === "preview") return "preview";
  throw Error("Use a local development database or an approved Vercel preview");
}
export const approved = (env = process.env) => {
  try {
    return Boolean(stage(env));
  } catch {
    return false;
  }
};
const secret = (value) => typeof value === "string" && value.length >= 32;
// Reports names only. Values never reach a log.
export function missingSettings(env = process.env) {
  if (stage(env) === "local") return [];
  const problems = [
    ...["PGHOST", "PGDATABASE", "GROWTH_DB_CA", "GROWTH_HOST"].filter((name) => !env[name]?.trim()),
    ...["GROWTH_RUNTIME_PASSWORD", "GROWTH_AUTH_PASSWORD", "GROWTH_DELIVERY_PASSWORD", "GROWTH_WORKER_PASSWORD", "GROWTH_CRON_SECRET"].filter(
      (name) => !secret(env[name]),
    ),
    ...(/^[a-f0-9]{64}$/i.test(env.GROWTH_MFA_SECRET ?? "") ? [] : ["GROWTH_MFA_SECRET"]),
  ];
  // Previews never take payments, and never use an owner or shared connection string.
  if ((env.GROWTH_PAYMENT_MODE ?? "fixture") !== "fixture") problems.push("GROWTH_PAYMENT_MODE");
  for (const name of ["DATABASE_URL", "PGSERVICE", "PGUSER"]) if (env[name]) problems.push(name);
  if (Object.keys(env).some((name) => /^VITE_.*(SECRET|PASSWORD|SERVICE_ROLE|DATABASE)/.test(name))) problems.push("VITE_ secret");
  return problems;
}
// One small pool per role. In a function instance, one request runs at a time per connection,
// and tenant context is set with set_config(..., true) inside each transaction, so a pooled
// connection carries nothing to the next request.
export function databaseConfig(role, { env = process.env, max = 5, password } = {}) {
  const common = { connectionTimeoutMillis: 4000, statement_timeout: 15000, max };
  if (stage(env) === "local") {
    if (env.PGDATABASE !== "growth" || !env.PGHOST || env.DATABASE_URL || env.PGSERVICE)
      throw Error("Use an isolated development or test database named growth");
    return { ...common, user: role, password: password || "", options: "-c search_path=growth" };
  }
  // Role-level search_path comes from 023.sql because a transaction pooler ignores startup options.
  return {
    ...common,
    host: env.PGHOST,
    port: Number(env.PGPORT || 6543),
    database: env.PGDATABASE,
    user: env.GROWTH_DB_TENANT ? `${role}.${env.GROWTH_DB_TENANT}` : role,
    password,
    ssl: { ca: env.GROWTH_DB_CA.replaceAll("\\n", "\n"), rejectUnauthorized: true },
    max: 2,
    idleTimeoutMillis: 5000,
    allowExitOnIdle: true,
  };
}
