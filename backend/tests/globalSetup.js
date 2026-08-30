import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env.test') });

export async function setup() {
  const { sequelize } = await import('../models/index.js');
  // force:true drops and recreates every table from the live Sequelize model
  // definitions (the app's actual source of truth) rather than the stale schema.sql.
  await sequelize.sync({ force: true });
  await sequelize.close();
}
