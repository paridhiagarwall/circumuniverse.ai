import fs from 'node:fs/promises';
import path from 'node:path';

// Tracks which scripts/*.sql migrations have been applied to a database (issue
// #133: prod used sync({ alter: false }) plus hand-run SQL, and nothing
// recorded what had actually been run — twice a migration was simply missed).
// Scripts are applied in filename order, each in its own transaction, and
// recorded in a tracking table only after they succeed.
export const TRACKING_TABLE = '_migrations';

export const listMigrationFiles = async (dir) =>
  (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

const ensureTable = (sequelize, table) =>
  sequelize.query(`CREATE TABLE IF NOT EXISTS "${table}" ("name" TEXT PRIMARY KEY, "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);

const appliedNames = async (sequelize, table) => {
  const [rows] = await sequelize.query(`SELECT "name" FROM "${table}"`);
  return new Set(rows.map((r) => r.name));
};

export const getStatus = async ({ sequelize, dir, table = TRACKING_TABLE }) => {
  await ensureTable(sequelize, table);
  const [files, applied] = await Promise.all([listMigrationFiles(dir), appliedNames(sequelize, table)]);
  return {
    applied: files.filter((f) => applied.has(f)),
    pending: files.filter((f) => !applied.has(f)),
    // Recorded as applied but the file is gone: worth surfacing, never fatal.
    missingFiles: [...applied].filter((n) => !files.includes(n)).sort()
  };
};

export const applyPending = async ({ sequelize, dir, table = TRACKING_TABLE, log = () => {} }) => {
  const { pending } = await getStatus({ sequelize, dir, table });
  const ran = [];
  for (const name of pending) {
    const sql = await fs.readFile(path.join(dir, name), 'utf-8');
    try {
      // eslint-disable-next-line no-await-in-loop
      await sequelize.transaction(async (transaction) => {
        await sequelize.query(sql, { transaction });
        await sequelize.query(`INSERT INTO "${table}" ("name") VALUES (:name)`, { replacements: { name }, transaction });
      });
    } catch (err) {
      err.message = `Migration ${name} failed (rolled back, nothing after it was run): ${err.message}`;
      err.ran = ran;
      throw err;
    }
    ran.push(name);
    log(`applied ${name}`);
  }
  return ran;
};

// Marks every current script as applied WITHOUT running it — for a database
// where they were already run by hand (e.g. production today).
export const baselineAll = async ({ sequelize, dir, table = TRACKING_TABLE }) => {
  const { pending } = await getStatus({ sequelize, dir, table });
  for (const name of pending) {
    // eslint-disable-next-line no-await-in-loop
    await sequelize.query(`INSERT INTO "${table}" ("name") VALUES (:name) ON CONFLICT DO NOTHING`, { replacements: { name } });
  }
  return pending;
};
