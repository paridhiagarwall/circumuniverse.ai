import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import * as Sentry from '@sentry/node';
import path from 'node:path';

// No-ops if SENTRY_DSN isn't set (dev/test never set it) — the SDK itself
// disables cleanly rather than erroring. Deliberately NOT the earliest
// possible import (express above is already loaded by the time this runs),
// so express's own internals aren't auto-instrumented; this is enough for
// setupExpressErrorHandler below and any explicit Sentry.captureException
// call elsewhere (e.g. authController.js's OTP-email failure) to actually
// report instead of being silently swallowed.
if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV });
}

import authRoutes from './routes/authRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import addressRoutes from './routes/addressRoutes.js';
import pushRoutes from './routes/pushRoutes.js';
import { getPublicSettings, getLegalDocument } from './controllers/settingsController.js';
import { publicTenant } from './middleware/tenantContext.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import { getStorefront, listBusinesses } from './controllers/workspaceController.js';
import { razorpayWebhook } from './controllers/paymentWebhookController.js';
import { protect } from './middleware/authMiddleware.js';
import { myPrices } from './controllers/customerPriceController.js';
import { listVisibleAttributes } from './controllers/attributeController.js';
import platformRoutes from './routes/platformRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import { deleteMyAccount } from './controllers/accountController.js';
import { createLimiter } from './middleware/rateLimiter.js';
import uploadRoutes from './routes/uploadRoutes.js';
import circumlyRoutes from './routes/circumlyRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { sequelize } from './models/index.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';
import { httpLogger } from './utils/logger.js';

const app = express();

// Render sits in front of this service as a single reverse-proxy hop —
// without this, req.ip and express-rate-limit both read the proxy's own
// address off X-Forwarded-For instead of the real client IP (seen live as
// express-rate-limit's ERR_ERL_UNEXPECTED_X_FORWARDED_FOR warning).
app.set('trust proxy', 1);

// First, so every request is logged — including one CORS or helmet itself
// rejects further down the chain.
app.use(httpLogger);

// Explicit allowlist instead of the wide-open default (which reflects any
// Origin) — the deployed frontend plus local Vite dev ports. FRONTEND_URL
// lets Render's env point at the real prod origin without a code change.
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:5174',
].filter(Boolean);

app.use(helmet());
// Gzip JSON responses (catalogue and order lists compress well); the app sits
// far from most of its users, so fewer bytes on the wire is real time saved.
app.use(compression());
app.use(cors({
  origin(origin, callback) {
    // No Origin header (curl, server-to-server, same-origin) — allow.
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  },
  credentials: true,
  // Every API call carries an Authorization header, so the browser sends a
  // CORS preflight (OPTIONS) first. Without this the browser remembers the
  // answer for only 5 seconds, so almost every request cost two round trips to
  // a server that is slow to answer; browsers cap this at 2 hours.
  maxAge: 7200,
  // The frontend (Vercel) and API (Render) are different origins, so the
  // browser hides this header from fetch() unless it is exposed; invoice PDF
  // downloads read the filename from it.
  exposedHeaders: ['Content-Disposition'],
}));
// Explicit rather than relying on Express's implicit default — every JSON
// body in this app is small (auth, cart, order payloads); file uploads go
// through multer, which enforces its own limit separately.
// Razorpay signs the exact bytes it sends, so this one route reads the body raw.
// It must come before the JSON parser below, which would consume and re-encode it.
app.post('/api/payments/razorpay/webhook/:tenantSlug', express.raw({ type: '*/*', limit: '200kb' }), razorpayWebhook);

app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.send('CircumUniverse API is running...');
});

// Reports real DB connectivity (unlike '/', which only proves the process is
// up). Deliberately separate from Render's healthCheckPath ('/'): pointing
// that at a DB-dependent check would make Render restart the whole service on
// every brief Supabase blip. Returns no error detail — just up/down.
app.get('/health', async (req, res) => {
  const uptime = Math.round(process.uptime());
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', db: 'up', uptime });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down', uptime });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/push', pushRoutes);
app.get('/api/settings/public', publicTenant, getPublicSettings);
// Password-guarded and irreversible, so rate limited like the auth endpoints.
app.post('/api/account/delete', protect, createLimiter(5), deleteMyAccount);
app.get('/api/settings/legal/:doc', publicTenant, getLegalDocument);
app.use('/api/circumly', circumlyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.get('/api/storefront/:slug', createLimiter(300), getStorefront);
app.get('/api/businesses', createLimiter(300), listBusinesses);
app.get('/api/prices/mine', protect, myPrices);
app.get('/api/attributes', publicTenant, listVisibleAttributes);
app.use('/api/platform', platformRoutes);
app.use('/api/ai', aiRoutes);
// Serving uploaded files (GET) needs no auth — the URL itself (a random UUID
// filename) is the only thing gating access, same tradeoff as any other
// unguessable-link file host. Uploading (POST, below) does require auth.
app.use('/api/uploads/requirements', express.static(path.join(process.cwd(), 'uploads', 'requirements')));
app.use('/api/uploads', uploadRoutes);

app.use(notFound);

// After routes/notFound (so it sees real errors, including the ones they
// throw) but before errorHandler (so Sentry gets the raw error, not
// errorHandler's prod-sanitized response). Default shouldHandleError only
// reports 5xx, so notFound()'s plain 404s (a normal, frequent, non-error
// outcome) don't spam Sentry.
Sentry.setupExpressErrorHandler(app);

app.use(errorHandler);

export default app;
