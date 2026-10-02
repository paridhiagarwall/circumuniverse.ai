import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Product } from '../models/index.js';

describe('SNE-TC-1440: GET /api/admin/out-of-stock (#84)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).get('/api/admin/out-of-stock'));
    expect(res.status).toBe(403);
  });

  it('lists out-of-stock products only, excluding in-stock and soft-deleted ones', async () => {
    const admin = await createUser({ role: 'admin' });
    const out = await seedProduct({ inStock: false });
    const inStock = await seedProduct({ inStock: true });
    const deleted = await seedProduct({ inStock: false });
    await Product.update({ deletedAt: new Date() }, { where: { id: deleted.id } });

    const res = await authed(admin.token)(request(app).get('/api/admin/out-of-stock'));
    expect(res.status).toBe(200);
    const ids = res.body.products.map((p) => p.id);
    expect(ids).toContain(out.id);
    expect(ids).not.toContain(inStock.id);
    expect(ids).not.toContain(deleted.id);
    expect(res.body.total).toBe(res.body.products.length);
  });
});
