import rateLimit from 'express-rate-limit';

// Same dev/test bypass reasoning as authRoutes.js's authLimiter: a full
// Playwright/vitest run creates far more orders/cart-mutations/quotations/
// uploads than any real abuse window would ever see, so only production
// enforces the real per-IP limit — outside it, the limit is high enough to
// never trip on legitimate local/CI traffic.
export const createLimiter = (prodLimit, windowMs = 15 * 60 * 1000) => rateLimit({
  windowMs,
  limit: process.env.NODE_ENV === 'production' ? prodLimit : 5000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again later.' }
});
