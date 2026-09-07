import { Sequelize } from 'sequelize';

const commonOptions = {
  dialect: 'postgres',
  logging: false, // Set to console.log to see SQL queries
  define: {
    freezeTableName: true, // Don't pluralize table names
    timestamps: false // We will handle createdAt/updatedAt manually or configure them per model
  }
};

// Production points DATABASE_URL at the managed Supabase Postgres instance,
// which requires SSL. Dev/test keep using the discrete DB_* vars against the
// local Docker Postgres — env overrides there let the automated test suite
// (backend/tests/) point at an isolated DB (e.g. sne_platform_test).
const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, {
      ...commonOptions,
      dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }
    })
  : new Sequelize(
      process.env.DB_NAME || 'sne_platform',
      process.env.DB_USER || 'paridhiagarwal',
      process.env.DB_PASSWORD || '',
      {
        ...commonOptions,
        host: process.env.DB_HOST || '127.0.0.1'
      }
    );

export default sequelize;
