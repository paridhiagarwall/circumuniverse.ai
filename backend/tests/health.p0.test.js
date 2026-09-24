import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';
import { sequelize } from '../models/index.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SNE-TC-0960: GET /health reports real DB connectivity', () => {
  it('returns 200 with db up when the database is reachable', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up' });
    expect(typeof res.body.uptime).toBe('number');
  });

  it('returns 503 with db down, and no error detail, when the database is unreachable', async () => {
    vi.spyOn(sequelize, 'authenticate').mockRejectedValue(new Error('connect ECONNREFUSED secret-host:5432'));
    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'degraded', db: 'down' });
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|secret-host/);
  });

  it('needs no auth', async () => {
    const res = await request(app).get('/health');
    expect(res.status).not.toBe(401);
  });

  it('leaves the plain "/" liveness route unchanged', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/running/);
  });
});
