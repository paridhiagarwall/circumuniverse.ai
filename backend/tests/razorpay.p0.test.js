import { describe, it, expect, vi } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { app, createUser, seedProduct } from './helpers.js';
import { Order } from '../models/index.js';

// Test-mode only — never hits the real Razorpay API. orders.create is mocked
// so these tests are deterministic and don't need real Razorpay credentials
// beyond the fake RAZORPAY_KEY_SECRET in .env.test (used for real HMAC math,
// same algorithm Razorpay itself uses, just against a fake shared secret).
const mockCreate = vi.fn(async ({ amount, currency, receipt }) => ({
  id: `order_mock_${receipt}`, amount, currency
}));
vi.mock('../config/razorpay.js', () => ({
  default: () => ({ orders: { create: mockCreate } })
}));

const validSignature = (orderId, paymentId) =>
  crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

const createPayableOrder = async (token, productId) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId, qty: 2 }] });
  return res.body; // paymentMethod omitted -> lands 'Payment Due', exactly what checkout now does for online methods
};

describe('SNE-TC-0921: createRazorpayOrder rejects an invalid paymentMethod', () => {
  it('returns 400 for a method other than pay_now/advance', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'bank_transfer' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0922: createRazorpayOrder rejects a non-owner', () => {
  it('returns 403', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(owner.token, product.id);
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${stranger.token}`)
      .send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0923: createRazorpayOrder is blocked while a custom item has no quotation yet', () => {
  it('returns 400 with reason unresolved_quotation', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom part', qty: 1 }] });
    const razorpayRes = await request(app).post(`/api/orders/${res.body.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'pay_now' });
    expect(razorpayRes.status).toBe(400);
    expect(razorpayRes.body.reason).toBe('unresolved_quotation');
  });
});

describe('SNE-TC-0924: createRazorpayOrder computes the right amount and stores razorpayOrderId', () => {
  it('pay_now uses the full total, advance uses 20%, both persisted with a payment_initiated timeline entry', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });

    const fullOrder = await createPayableOrder(user.token, product.id); // subtotal 2000
    const fullRes = await request(app).post(`/api/orders/${fullOrder.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'pay_now' });
    expect(fullRes.status).toBe(200);
    expect(fullRes.body.amount).toBe(200000); // ₹2000 in paise
    expect(fullRes.body.keyId).toBeTruthy();

    const advanceOrder = await createPayableOrder(user.token, product.id);
    const advanceRes = await request(app).post(`/api/orders/${advanceOrder.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'advance' });
    expect(advanceRes.status).toBe(200);
    expect(advanceRes.body.amount).toBe(40000); // 20% of ₹2000 = ₹400, in paise

    const stored = await Order.findByPk(advanceOrder.id, { include: [{ association: 'timeline' }] });
    expect(stored.razorpayOrderId).toBe(advanceRes.body.razorpayOrderId);
    expect(stored.paymentStatus).toBe('Payment Due'); // not yet marked paid — only verify does that
    expect(stored.timeline.some(t => t.status === 'payment_initiated')).toBe(true);
  });
});

describe('SNE-TC-0925: verifyRazorpayPayment rejects missing verification fields', () => {
  it('returns 400', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0926: verifyRazorpayPayment rejects a razorpay_order_id that does not match this order', () => {
  it('returns 400, does not mark paid', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });

    const fakeOrderId = 'order_some_other_order';
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: fakeOrderId,
        razorpay_payment_id: 'pay_fake',
        razorpay_signature: validSignature(fakeOrderId, 'pay_fake'),
        paymentMethod: 'pay_now'
      });
    expect(res.status).toBe(400);
    const stored = await Order.findByPk(order.id);
    expect(stored.paymentStatus).toBe('Payment Due');
  });
});

describe('SNE-TC-0927: verifyRazorpayPayment rejects an invalid signature', () => {
  it('returns 400, does not mark paid', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    const createRes = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });

    const res = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: 'pay_fake',
        razorpay_signature: 'not-a-real-signature',
        paymentMethod: 'pay_now'
      });
    expect(res.status).toBe(400);
    const stored = await Order.findByPk(order.id);
    expect(stored.paymentStatus).toBe('Payment Due');
  });
});

describe('SNE-TC-0928: verifyRazorpayPayment with a genuine signature marks the order Paid (pay_now)', () => {
  it('sets paymentStatus Paid, stores razorpayPaymentId, writes exactly one payment_paid event (no duplicate payment_initiated)', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    const createRes = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });

    const paymentId = 'pay_test_success_1';
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature(createRes.body.razorpayOrderId, paymentId),
        paymentMethod: 'pay_now'
      });
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe('Paid');
    expect(res.body.razorpayPaymentId).toBe(paymentId);

    const initiatedCount = res.body.timeline.filter(t => t.status === 'payment_initiated').length;
    const paidCount = res.body.timeline.filter(t => t.status === 'payment_paid').length;
    expect(initiatedCount).toBe(1); // written once, at create time — not duplicated at verify
    expect(paidCount).toBe(1);
  });
});

describe('SNE-TC-0929: verifyRazorpayPayment with advance marks Advance Paid at 20%', () => {
  it('advance amount matches create-time calculation', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id); // total 2000, advance 400
    const createRes = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'advance' });

    const paymentId = 'pay_test_advance_1';
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature(createRes.body.razorpayOrderId, paymentId),
        paymentMethod: 'advance'
      });
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe('Advance Paid');
    expect(res.body.advance).toBe(400);
  });
});

describe('SNE-TC-0930: verifyRazorpayPayment rejects a replayed verify on an already-paid order', () => {
  it('second call with the same genuine signature returns 400 already_paid', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    const createRes = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    const paymentId = 'pay_test_replay_1';
    const signature = validSignature(createRes.body.razorpayOrderId, paymentId);
    const verifyBody = { razorpay_order_id: createRes.body.razorpayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature, paymentMethod: 'pay_now' };

    const first = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`).send(verifyBody);
    expect(first.status).toBe(200);

    const second = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`).send(verifyBody);
    expect(second.status).toBe(400);
    expect(second.body.reason).toBe('already_paid');
  });
});

describe('SNE-TC-0931: schema.sql defines every column the Order model declares', () => {
  it('does not drift from Order model attributes (same class of bug PR #60 fixed for Product.minOrder)', () => {
    const schemaSql = readFileSync(new URL('../schema.sql', import.meta.url), 'utf-8');
    const orderTableMatch = schemaSql.match(/CREATE TABLE\s+"Order"\s*\(([\s\S]*?)\n\);/i);
    expect(orderTableMatch, 'schema.sql should define an Order table').toBeTruthy();
    const tableBody = orderTableMatch[1];

    const modelColumns = Object.keys(Order.getAttributes());
    const missing = modelColumns.filter((col) => !new RegExp(`"${col}"`, 'i').test(tableBody));
    expect(missing, `columns present on the Order model but missing from schema.sql: ${missing.join(', ')}`).toEqual([]);
  });
});
