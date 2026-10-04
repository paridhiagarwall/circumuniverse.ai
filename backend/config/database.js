import { Sequelize } from 'sequelize';

// Keep a couple of connections open instead of Sequelize's default of dropping
// them after 10 idle seconds: with the database in another datacentre, every
// reconnect (TCP + TLS + auth) costs several hundred milliseconds, and quiet
// periods between requests were paying it again and again.
const pool = { max: 10, min: 2, idle: 60_000, acquire: 30_000, evict: 20_000 };

const commonOptions = {
  dialect: 'postgres',
  pool,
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
      dialectOptions: { ssl: { require: true, rejectUnauthorized: false }, keepAlive: true }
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
