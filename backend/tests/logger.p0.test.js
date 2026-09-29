import { describe, it, expect } from 'vitest';
import request from 'supertest';
import pino from 'pino';
import { Writable } from 'node:stream';
import { app } from './helpers.js';
import { REDACT_PATHS, shouldSkipAccessLog } from '../utils/logger.js';

describe('SNE-TC-1304: every response carries a request-id for correlation (#138)', () => {
  it('a successful request gets a non-empty X-Request-Id header', async () => {
    const res = await request(app).get('/api/products?pageSize=1');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('a 404 and an auth-rejected request each get their own X-Request-Id header', async () => {
    const notFound = await request(app).get('/api/this-route-does-not-exist');
    const unauthorized = await request(app).get('/api/auth/me');
    expect(notFound.headers['x-request-id']).toBeTruthy();
    expect(unauthorized.headers['x-request-id']).toBeTruthy();
  });

  it('two separate requests get two different request ids (real per-request correlation)', async () => {
    const a = await request(app).get('/api/products?pageSize=1');
    const b = await request(app).get('/api/products?pageSize=1');
    expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
  });

  it('a client-supplied X-Request-Id is echoed back, not replaced', async () => {
    const res = await request(app).get('/api/products?pageSize=1').set('X-Request-Id', 'from-the-client-123');
    expect(res.headers['x-request-id']).toBe('from-the-client-123');
  });

  it("the error response body's requestId matches the response header, for a production error", async () => {
    process.env.NODE_ENV = 'production';
    try {
      const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{not valid json');
      expect(res.body.requestId).toBe(res.headers['x-request-id']);
    } finally {
      process.env.NODE_ENV = 'test';
    }
  });
});

describe('SNE-TC-1305: structured logging never leaks a token or cookie (#126)', () => {
  const captured = () => {
    const chunks = [];
    const stream = new Writable({ write(chunk, _enc, cb) { chunks.push(chunk.toString()); cb(); } });
    const testLogger = pino({ redact: REDACT_PATHS }, stream);
    return { testLogger, lines: () => chunks.join('') };
  };

  it('redacts an Authorization header', () => {
    const { testLogger, lines } = captured();
    testLogger.info({ req: { headers: { authorization: 'Bearer super-secret-jwt-value' } } }, 'test');
    expect(lines()).not.toContain('super-secret-jwt-value');
    expect(lines()).toContain('[redacted]');
  });

  it('redacts a cookie header', () => {
    const { testLogger, lines } = captured();
    testLogger.info({ req: { headers: { cookie: 'session=super-secret-session-id' } } }, 'test');
    expect(lines()).not.toContain('super-secret-session-id');
  });
});

describe('SNE-TC-1306: the health check is excluded from access logging (#138)', () => {
  it('shouldSkipAccessLog is true for /health and false for a real API route', () => {
    expect(shouldSkipAccessLog({ url: '/health' })).toBe(true);
    expect(shouldSkipAccessLog({ url: '/api/products' })).toBe(false);
  });
});
