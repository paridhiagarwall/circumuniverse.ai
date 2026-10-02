import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order } from '../models/index.js';

const place = async (token, productId) =>
  (await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId, qty: 1 }] })).body;

describe('SNE-TC-1400: GET /api/orders admin search and date filter (#83)', () => {
  it('filters by customer email and by order id', async () => {
    const admin = await createUser({ role: 'admin' });
    const a = await createUser();
    const b = await createUser();
    const product = await seedProduct();
    const orderA = await place(a.token, product.id);
    const orderB = await place(b.token, product.id);

    const byEmail = await authed(admin.token)(request(app).get(`/api/orders?search=${encodeURIComponent(a.email)}`));
    expect(byEmail.status).toBe(200);
    expect(byEmail.body.map((o) => o.id)).toEqual([orderA.id]);

    const byId = await authed(admin.token)(request(app).get(`/api/orders?search=${orderB.id}`));
    expect(byId.body.map((o) => o.id)).toEqual([orderB.id]);
  });

  it('filters by IST date range', async () => {
    const admin = await createUser({ role: 'admin' });
    const c = await createUser();
    const product = await seedProduct();
    const old = await place(c.token, product.id);
    await Order.update({ createdAt: new Date('2020-03-15T10:00:00Z') }, { where: { id: old.id } });
    const recent = await place(c.token, product.id);

    const inRange = await authed(admin.token)(request(app).get(`/api/orders?search=${encodeURIComponent(c.email)}&from=2020-03-01&to=2020-03-31`));
    expect(inRange.body.map((o) => o.id)).toEqual([old.id]);
    const all = await authed(admin.token)(request(app).get(`/api/orders?search=${encodeURIComponent(c.email)}`));
    expect(all.body.map((o) => o.id).sort()).toEqual([old.id, recent.id].sort());
  });

  it('ignores search for a customer: still only their own orders', async () => {
    const a = await createUser();
    const b = await createUser();
    const product = await seedProduct();
    const orderA = await place(a.token, product.id);
    await place(b.token, product.id);
    const res = await authed(a.token)(request(app).get(`/api/orders?search=${encodeURIComponent(b.email)}`));
    expect(res.body.map((o) => o.id)).toEqual([orderA.id]);
  });
});
