import { sequelize } from '../models/index.js';
import { GLOBAL_MODELS } from '../models/tenantColumn.js';

// Tables that must carry tenantId, derived from the models themselves so the
// list can never drift from the code.
export const tenantOwnedTables = () =>
  Object.keys(sequelize.models).filter((name) => !GLOBAL_MODELS.includes(name));

// Returns the tenant-owned tables that do not yet have a tenantId column in the
// connected database.
export const tablesMissingTenantId = async () => {
  const [rows] = await sequelize.query(
    `SELECT table_name FROM information_schema.columns
     WHERE table_schema = current_schema() AND column_name = 'tenantId'`
  );
  const have = new Set(rows.map((r) => r.table_name));
  return tenantOwnedTables().filter((t) => !have.has(t));
};

// Called at boot. The app reads tenantId on every tenant-owned table, so
// starting against a database that has not been migrated would fail on the
// first request. Failing at boot with the fix in the message is kinder, and
// keeps the previous healthy deploy in rotation on the host.
export const assertTenantSchema = async () => {
  const missing = await tablesMissingTenantId();
  if (missing.length) {
    throw new Error(
      `Database is missing tenantId on: ${missing.join(', ')}. ` +
      'Apply the tenant migration first: cd backend && npm run migrate apply --yes'
    );
  }
};
