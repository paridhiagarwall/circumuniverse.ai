// Must run before app.js is imported — see instrument.js.
import './instrument.js';

import dotenv from 'dotenv';
import { sequelize, syncDb } from './models/index.js';
import app from './app.js';
import { assertEnv } from './config/validateEnv.js';

dotenv.config();
assertEnv();

const PORT = process.env.PORT || 5000;

// Test DB and start server
sequelize.authenticate()
  .then(() => {
    console.log('✅ Database connection has been established successfully.');
    return syncDb();
  })
  .then(() => {
    console.log('✅ Database synced successfully.');
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ Unable to connect to the database:', err);
  });

// Keep event loop alive
setInterval(() => {}, 1000 * 60 * 60);
