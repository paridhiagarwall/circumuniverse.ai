import { Sequelize } from 'sequelize';

// Env overrides let the automated test suite (backend/tests/) point at an isolated
// DB (e.g. sne_platform_test) without touching the hardcoded dev defaults below.
const sequelize = new Sequelize(
  process.env.DB_NAME || 'sne_platform',
  process.env.DB_USER || 'paridhiagarwal',
  process.env.DB_PASSWORD || '',
  {
    host: process.env.DB_HOST || '127.0.0.1',
    dialect: 'postgres',
    logging: false, // Set to console.log to see SQL queries
    define: {
      freezeTableName: true, // Don't pluralize table names
      timestamps: false // We will handle createdAt/updatedAt manually or configure them per model
    }
  }
);

export default sequelize;
