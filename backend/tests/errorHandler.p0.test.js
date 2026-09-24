import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';

const originalNodeEnv = process.env.NODE_ENV;
afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
});

describe('SNE-TC-0944: errorHandler does not leak raw error messages in production', () => {
  it('returns a generic message for an unhandled error when NODE_ENV=production', async () => {
    process.env.NODE_ENV = 'production';
    // Malformed JSON body is rejected by express.json() before any controller
    // runs, so it reaches errorHandler as a genuinely unhandled error — the
    // same class of raw, internals-revealing error message issue #127 flagged.
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{not valid json');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Something went wrong. Please try again.');
    expect(res.body.stack).toBeNull();
  });

  it('still returns the real message outside production', async () => {
    process.env.NODE_ENV = 'test';
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{not valid json');
    expect(res.status).toBe(400);
    expect(res.body.message).not.toBe('Something went wrong. Please try again.');
  });

  it('keeps the deliberate 404 message even in production', async () => {
    process.env.NODE_ENV = 'production';
    const res = await request(app).get('/api/this-route-does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });
});

describe('SNE-TC-0959: JSON request bodies are size-limited', () => {
  it('rejects a body over 100kb with 413', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ phone: '9999999999', password: 'x'.repeat(150 * 1024) }));
    expect(res.status).toBe(413);
  });

  it('still accepts a normal-sized body', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ phone: '9999999999', password: 'wrong-password' });
    expect(res.status).not.toBe(413);
  });
});
