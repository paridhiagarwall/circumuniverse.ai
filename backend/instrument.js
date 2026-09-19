// Must be imported before anything else (see server.js) so Sentry's
// auto-instrumentation can hook into http/express before they're required.
// No-ops entirely if SENTRY_DSN isn't set — safe to leave unset locally.
//
// Loads its own dotenv config rather than relying on server.js having
// already called it — since ES module imports all finish evaluating before
// any of the importing module's own top-level statements run, a plain
// `dotenv.config()` call in server.js would still be pending by the time
// this file's top-level code runs, even if that call appears earlier in
// server.js's source.
import dotenv from 'dotenv';
import * as Sentry from '@sentry/node';

dotenv.config();

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
  });
}
