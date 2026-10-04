// Must run before app.js is imported — see instrument.js.
import './instrument.js';

import dotenv from 'dotenv';
import { sequelize, syncDb, ensureDefaultTenant, ensureDefaultSubscription } from './models/index.js';
import { ensureDefaultPlans } from './utils/plans.js';
import { assertTenantSchema } from './utils/tenantSchemaCheck.js';
import app from './app.js';
import { assertEnv } from './config/validateEnv.js';
import { logger } from './utils/logger.js';

dotenv.config();
assertEnv();

const PORT = process.env.PORT || 5000;

// Test DB and start server
sequelize.authenticate()
  .then(() => {
    logger.info('✅ Database connection has been established successfully.');
    return syncDb();
  })
  .then(() => assertTenantSchema())
  .then(() => ensureDefaultTenant())
  .then(() => ensureDefaultPlans())
  .then(() => ensureDefaultSubscription())
  .then(() => {
    logger.info('✅ Database synced successfully.');
    app.listen(PORT, () => {
      logger.info(`🚀 Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    logger.error({ err }, '❌ Startup failed (database connect/sync)');
    // The keep-alive interval below would otherwise hold the process open with
    // no listening port, so the host only reports "No open ports detected"
    // minutes later instead of a clear failed deploy (and keeps the broken
    // build in rotation instead of the previous healthy one).
    process.exit(1);
  });

// Keep event loop alive
setInterval(() => {}, 1000 * 60 * 60);
