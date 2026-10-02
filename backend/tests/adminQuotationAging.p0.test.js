import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { Quotation } from '../models/index.js';

const placeCustom = async (token, nameEn) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'custom', nameEn, qty: 2 }] });
  return res.body;
};

describe('SNE-TC-1450: GET /api/admin/quotations/aging (#85)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).get('/api/admin/quotations/aging'));
    expect(res.status).toBe(403);
  });

  it('lists an unquoted custom item as awaiting a quote, then as expiring once quoted', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const order = await placeCustom(customer.token, `Hydraulic hose ${Date.now()}`);
    const item = order.items[0];

    const before = await authed(admin.token)(request(app).get('/api/admin/quotations/aging'));
    expect(before.status).toBe(200);
    const waiting = before.body.awaitingQuote.find((r) => r.orderItemId === item.id);
    expect(waiting.orderId).toBe(order.id);
    expect(waiting.ageDays).toBe(0);

    const quoted = await authed(admin.token)(request(app).post(`/api/orders/${order.id}/items/${item.id}/quotations`)).send({ quotedAmount: 1500 });
    expect(quoted.status).toBe(201);

    const after = await authed(admin.token)(request(app).get('/api/admin/quotations/aging'));
    const exp = after.body.expiring.find((r) => r.orderId === order.id);
    expect(exp.quotedAmount).toBe(1500);
    expect(exp.daysLeft).toBe(7);
    expect(exp.lapsed).toBe(false);
  });

  it('flags a quotation past its expiry as lapsed and sorts soonest expiry first', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const a = await placeCustom(customer.token, `Item A ${Date.now()}`);
    const b = await placeCustom(customer.token, `Item B ${Date.now()}`);
    await authed(admin.token)(request(app).post(`/api/orders/${a.id}/items/${a.items[0].id}/quotations`)).send({ quotedAmount: 100 });
    await authed(admin.token)(request(app).post(`/api/orders/${b.id}/items/${b.items[0].id}/quotations`)).send({ quotedAmount: 200 });
    await Quotation.update({ expiresAt: new Date(Date.now() - 60 * 60 * 1000) }, { where: { orderId: b.id } });

    const res = await authed(admin.token)(request(app).get('/api/admin/quotations/aging'));
    const ids = res.body.expiring.map((r) => r.orderId);
    expect(ids.indexOf(b.id)).toBeLessThan(ids.indexOf(a.id));
    expect(res.body.expiring.find((r) => r.orderId === b.id).lapsed).toBe(true);
  });
});
