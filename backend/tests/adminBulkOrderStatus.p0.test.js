import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';

const createUnpaidOrder = async (token, productId) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId, qty: 1 }] });
  return res.body;
};

describe('SNE-TC-1370: PUT /api/orders/bulk/status updates several orders at once (#79)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).put('/api/orders/bulk/status'))
      .send({ orderIds: ['x'], status: 'Processing' });
    expect(res.status).toBe(403);
  });

  it('rejects an empty or missing orderIds array', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).put('/api/orders/bulk/status'))
      .send({ orderIds: [], status: 'Processing' });
    expect(res.status).toBe(400);
  });

  it('rejects more than 100 orders at once', async () => {
    const admin = await createUser({ role: 'admin' });
    const orderIds = Array.from({ length: 101 }, (_, i) => `fake-${i}`);
    const res = await authed(admin.token)(request(app).put('/api/orders/bulk/status'))
      .send({ orderIds, status: 'Processing' });
    expect(res.status).toBe(400);
  });

  it('updates every paid order to the new status and reports the count', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });

    const orderA = await createUnpaidOrder(customer.token, product.id);
    const orderB = await createUnpaidOrder(customer.token, product.id);
    await authed(admin.token)(request(app).put(`/api/orders/${orderA.id}`)).send({ paymentStatus: 'Paid' });
    await authed(admin.token)(request(app).put(`/api/orders/${orderB.id}`)).send({ paymentStatus: 'Paid' });

    const res = await authed(admin.token)(request(app).put('/api/orders/bulk/status'))
      .send({ orderIds: [orderA.id, orderB.id], status: 'Dispatched' });

    expect(res.status).toBe(200);
    expect(res.body.updated).toBe(2);
    expect(res.body.failed).toBe(0);

    const checkA = await authed(admin.token)(request(app).get(`/api/orders/${orderA.id}`));
    expect(checkA.body.status).toBe('Dispatched');
  });

  it('reports a per-order failure without blocking the rest of the batch', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });

    const paidOrder = await createUnpaidOrder(customer.token, product.id);
    const unpaidOrder = await createUnpaidOrder(customer.token, product.id);
    await authed(admin.token)(request(app).put(`/api/orders/${paidOrder.id}`)).send({ paymentStatus: 'Paid' });

    const res = await authed(admin.token)(request(app).put('/api/orders/bulk/status'))
      .send({ orderIds: [paidOrder.id, unpaidOrder.id], status: 'Dispatched' });

    expect(res.status).toBe(200);
    expect(res.body.updated).toBe(1);
    expect(res.body.failed).toBe(1);
    const failedResult = res.body.results.find((r) => r.id === unpaidOrder.id);
    expect(failedResult.ok).toBe(false);
    expect(failedResult.message).toMatch(/fully paid/i);

    const checkPaid = await authed(admin.token)(request(app).get(`/api/orders/${paidOrder.id}`));
    expect(checkPaid.body.status).toBe('Dispatched');
    const checkUnpaid = await authed(admin.token)(request(app).get(`/api/orders/${unpaidOrder.id}`));
    expect(checkUnpaid.body.status).not.toBe('Dispatched');
  });

  it('reports a non-existent order id as a per-item failure, not a 500', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(customer.token, product.id);
    await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ paymentStatus: 'Paid' });

    const res = await authed(admin.token)(request(app).put('/api/orders/bulk/status'))
      .send({ orderIds: [order.id, 'does-not-exist'], status: 'Processing' });

    expect(res.status).toBe(200);
    expect(res.body.updated).toBe(1);
    expect(res.body.failed).toBe(1);
    expect(res.body.results.find((r) => r.id === 'does-not-exist').message).toMatch(/not found/i);
  });
});
