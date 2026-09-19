import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createLimiter } from '../middleware/rateLimiter.js';

// The real app never exercises the production limit in tests (NODE_ENV=test
// uses limit:5000, same reasoning as authRoutes.js's authLimiter) — so this
// tests the createLimiter mechanism itself, in isolation, against a tiny
// standalone app rather than flipping NODE_ENV on the full app (which would
// also change unrelated production-only behavior like error sanitization).
describe('SNE-TC-0960: createLimiter enforces its production limit', () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = originalEnv; });

  it('blocks the request after the configured limit is exceeded', async () => {
    process.env.NODE_ENV = 'production';
    const app = express();
    app.get('/test', createLimiter(3), (req, res) => res.json({ ok: true }));

    for (let i = 0; i < 3; i++) {
      const res = await request(app).get('/test');
      expect(res.status).toBe(200);
    }
    const blocked = await request(app).get('/test');
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/too many requests/i);
  });

  it('does not enforce the production limit outside production', async () => {
    process.env.NODE_ENV = 'development';
    const app = express();
    app.get('/test', createLimiter(1), (req, res) => res.json({ ok: true }));

    for (let i = 0; i < 5; i++) {
      const res = await request(app).get('/test');
      expect(res.status).toBe(200);
    }
  });
});
