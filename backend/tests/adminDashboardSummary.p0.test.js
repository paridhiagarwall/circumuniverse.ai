import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order } from '../models/index.js';

const placeOrder = async (token, productId) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId, qty: 1 }] });
  return res.body;
};

const placeCustomItemOrder = async (token) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'custom', nameEn: 'Needs a quote', qty: 1 }] });
  return res.body;
};

describe('SNE-TC-1380: GET /api/admin/dashboard-summary (#80)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).get('/api/admin/dashboard-summary'));
    expect(res.status).toBe(403);
  });

  it('counts orders with an unresolved quotation item', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    await placeCustomItemOrder(customer.token);

    const res = await authed(admin.token)(request(app).get('/api/admin/dashboard-summary'));
    expect(res.status).toBe(200);
    expect(res.body.pendingQuotations).toBeGreaterThanOrEqual(1);
  });

  it('counts paid orders still in Processing as needing dispatch action', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    const order = await placeOrder(customer.token, product.id);
    // New orders start at status 'Pending' — explicitly move to Processing,
    // same as an admin confirming the order, not just marking it paid.
    await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status: 'Processing', paymentStatus: 'Paid' });

    const res = await authed(admin.token)(request(app).get('/api/admin/dashboard-summary'));
    expect(res.status).toBe(200);
    expect(res.body.needsDispatch).toBeGreaterThanOrEqual(1);
  });

  it('counts an order with today\'s delivery date, not yet dispatched, in the dispatch queue', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    const order = await placeOrder(customer.token, product.id);
    const today = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    // Set directly — rescheduleOrder requires a future date and owner-only
    // access, neither of which is what this test needs to exercise.
    await Order.update({ deliveryDate: today }, { where: { id: order.id } });

    const res = await authed(admin.token)(request(app).get('/api/admin/dashboard-summary'));
    expect(res.status).toBe(200);
    expect(res.body.todayDispatchQueue).toBeGreaterThanOrEqual(1);
  });
});
