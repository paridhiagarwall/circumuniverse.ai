import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env.test') });

export async function setup() {
  const { sequelize, ensureDefaultTenant, ensureDefaultSubscription } = await import('../models/index.js');
  const { ensureDefaultPlans } = await import('../utils/plans.js');
  // sync() only ever creates tables from the models — it never runs a raw-SQL
  // migration, so a fresh test database (this one, or CI's ephemeral Postgres
  // container) has no extensions at all unless created here. pg_trgm backs
  // both the catalogue's trigram search indexes (#139) and the fuzzy-match
  // fallback in getProducts (#105); without it those tests fail with
  // "operator does not exist" on a brand new database, not a real app bug.
  await sequelize.query('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
  // force:true drops and recreates every table from the live Sequelize model
  // definitions (the app's actual source of truth) rather than the stale schema.sql.
  await sequelize.sync({ force: true });
  await ensureDefaultTenant();
  await ensureDefaultPlans();
  await ensureDefaultSubscription();
  await sequelize.close();
}
