// Usage (from backend/, with DATABASE_URL or DB_* pointing at the target DB):
//   node scripts/migrate.js status            show applied / pending scripts (default)
//   node scripts/migrate.js apply --yes       run pending scripts in order
//   node scripts/migrate.js baseline --yes    record all current scripts as applied
//                                             WITHOUT running them (use once, on a
//                                             DB where they were already run by hand)
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sequelize from '../config/database.js';
import { getStatus, applyPending, baselineAll } from './migrationRunner.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const [command = 'status', ...flags] = process.argv.slice(2);
const confirmed = flags.includes('--yes');

const run = async () => {
  // Always say which database this is about to touch.
  console.log(`Target database: ${sequelize.config.database} on ${sequelize.config.host}`);
  if (command === 'status') {
    const { applied, pending, missingFiles } = await getStatus({ sequelize, dir });
    console.log(`Applied (${applied.length}):\n${applied.map((n) => `  ${n}`).join('\n') || '  none'}`);
    console.log(`Pending (${pending.length}):\n${pending.map((n) => `  ${n}`).join('\n') || '  none'}`);
    if (missingFiles.length) console.log(`Recorded but file missing:\n${missingFiles.map((n) => `  ${n}`).join('\n')}`);
  } else if (command === 'apply' || command === 'baseline') {
    const { pending } = await getStatus({ sequelize, dir });
    if (!confirmed) {
      console.log(`${command} would affect ${pending.length} script(s):\n${pending.map((n) => `  ${n}`).join('\n') || '  none'}\nRe-run with --yes to proceed.`);
    } else if (command === 'apply') {
      const ran = await applyPending({ sequelize, dir, log: console.log });
      console.log(`Done. Applied ${ran.length} script(s).`);
    } else {
      const marked = await baselineAll({ sequelize, dir });
      console.log(`Done. Marked ${marked.length} script(s) as applied without running them.`);
    }
  } else {
    console.error(`Unknown command "${command}". Use status, apply, or baseline.`);
    process.exitCode = 1;
  }
};

run()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => sequelize.close());
