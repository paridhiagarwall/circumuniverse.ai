import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';

describe('CORS preflight is cacheable by the browser', () => {
  it('tells the browser it may remember the answer for two hours', async () => {
    const res = await request(app).options('/api/products')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-max-age']).toBe('7200');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('still refuses an origin that is not on the allowlist', async () => {
    const res = await request(app).options('/api/products')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'GET');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
