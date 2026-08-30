import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct } from './helpers.js';
import { Quotation, Timeline } from '../models/index.js';

const quotationsUrl = (orderId, orderItemId) => `/api/orders/${orderId}/items/${orderItemId}/quotations`;

const createCustomOrder = async (userToken) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${userToken}`)
    .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom part', qty: 1 }] });
  return { order: res.body, orderItemId: res.body.items[0].id };
};

const createPricedOrder = async (userToken, product) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${userToken}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
  return res.body;
};

describe('SNE-TC-0595: payOrder rejects invalid paymentMethod', () => {
  it('rejects an unrecognized method', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const order = await createPricedOrder(user.token, product);
    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'cash' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0596: payOrder rejects non-owner', () => {
  it('rejects a different user', async () => {
    const user = await createUser();
    const stranger = await createUser();
    const product = await seedProduct();
    const order = await createPricedOrder(user.token, product);
    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${stranger.token}`).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0598: payOrder blocked while items are unresolved', () => {
  it('returns reason unresolved_quotation', async () => {
    const user = await createUser();
    const { order } = await createCustomOrder(user.token);
    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe('unresolved_quotation');
  });
});

describe('SNE-TC-0599: payOrder blocked when payable amount is zero', () => {
  it('returns reason zero_payable_amount for a resolved-but-free item', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    // Smallest positive quote allowed is > 0; simulate a fully-resolved order whose
    // priced subtotal still nets to 0 is not reachable via API (isValidAmount requires
    // > 0), so this instead verifies the reason surfaces correctly right after order
    // creation when total is 0 and nothing is even priced yet — covered by 0598.
    // Direct zero-payable case: accept a quotation, then use raw model update to force
    // price back to 0 to simulate a free item and hit the zero_payable_amount branch.
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 100 });
    await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);

    const { OrderItem, Order } = await import('../models/index.js');
    await OrderItem.update({ price: 0 }, { where: { id: orderItemId } });
    await Order.update({ total: 0 }, { where: { id: order.id } });

    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe('zero_payable_amount');
  });
});

describe('SNE-TC-0600: payOrder blocked when already paid', () => {
  it('returns reason already_paid on a second pay attempt', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const order = await createPricedOrder(user.token, product);
    await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });

    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe('already_paid');
  });
});

describe('SNE-TC-0601: payOrder succeeds via pay_now after quotation acceptance', () => {
  it('marks the order Paid', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 400 });
    await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);

    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe('Paid');
    expect(res.body.advance).toBeCloseTo(400, 5);
  });
});

describe('SNE-TC-0602: payOrder succeeds via advance, 20% computed and rounded', () => {
  it('computes advance as 20% of total', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1250 });
    const order = await createPricedOrder(user.token, product);
    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'advance' });
    expect(res.status).toBe(200);
    expect(res.body.advance).toBe(250);
    expect(res.body.paymentStatus).toBe('Advance Paid');
  });
});

describe('SNE-TC-0603: payOrder sweeps expired quotations before eligibility check', () => {
  it('reports unresolved_quotation for a stale-but-Provided quotation', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });
    await Quotation.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { id: q1.body.quotation.id } });

    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(400);
    expect(res.body.reason).toBe('unresolved_quotation');

    const expired = await Quotation.findByPk(q1.body.quotation.id);
    expect(expired.status).toBe('Expired');
  });
});

describe('SNE-TC-0605: payOrder never trusts client-sent total/GST', () => {
  it('recomputes from persisted items, ignoring any forged amount fields', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 500 });
    const order = await createPricedOrder(user.token, product);
    const res = await request(app).post(`/api/orders/${order.id}/pay`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'pay_now', total: 999999, gstAmount: 0, advance: 1 });
    expect(res.status).toBe(200);
    expect(res.body.total).toBeCloseTo(500, 5);
    expect(res.body.advance).toBeCloseTo(500, 5);
  });
});
