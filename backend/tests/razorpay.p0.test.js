import { describe, it, expect, vi } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { app, createUser, seedProduct } from './helpers.js';
import { Order } from '../models/index.js';

// Test-mode only — never hits the real Razorpay API. Mocks Razorpay's own
// order bookkeeping (amount_paid/amount_due) so verifyRazorpayPayment's
// source-of-truth fetch behaves like the real thing across multiple
// installments on the same order, without needing real Razorpay credentials
// beyond the fake RAZORPAY_KEY_SECRET in .env.test (used for real HMAC math,
// same algorithm Razorpay itself uses, just against a fake shared secret).
const mockOrders = new Map(); // razorpayOrderId -> { id, amount, currency, amount_paid, amount_due, partial_payment }

const mockCreate = vi.fn(async ({ amount, currency, receipt, partial_payment, first_payment_min_amount }) => {
  const id = `order_mock_${receipt}_${mockOrders.size}`;
  const record = { id, amount, currency, amount_paid: 0, amount_due: amount, partial_payment: !!partial_payment, first_payment_min_amount };
  mockOrders.set(id, record);
  return record;
});
const mockFetch = vi.fn(async (orderId) => {
  const record = mockOrders.get(orderId);
  if (!record) throw new Error(`mock Razorpay order not found: ${orderId}`);
  return record;
});
vi.mock('../config/razorpay.js', () => ({
  default: () => ({ orders: { create: mockCreate, fetch: mockFetch } })
}));

// Simulates a payment having already landed against a mock Razorpay order —
// in reality this happens inside Checkout.js before verify is ever called;
// verify's job is just to read the resulting state back via fetch().
const simulatePayment = (razorpayOrderId, paidPaise) => {
  const record = mockOrders.get(razorpayOrderId);
  record.amount_paid += paidPaise;
  record.amount_due = record.amount - record.amount_paid;
};

const validSignature = (orderId, paymentId) =>
  crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

const createPayableOrder = async (token, productId, qty = 2) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId, qty }] });
  return res.body; // paymentMethod omitted -> lands 'Payment Due', exactly what checkout now does for online methods
};

describe('SNE-TC-0921: createRazorpayOrder rejects an invalid paymentMethod', () => {
  it('returns 400 for a method other than pay_now/scheduled', async () => {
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

describe('SNE-TC-0924: createRazorpayOrder amounts — pay_now is the full total, scheduled is a 20% partial-payment order', () => {
  it('pay_now: full amount, no partial_payment flag. scheduled: first_payment_min_amount = 20%, amount returned is that 20%', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });

    const fullOrder = await createPayableOrder(user.token, product.id); // subtotal 2000
    const fullRes = await request(app).post(`/api/orders/${fullOrder.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'pay_now' });
    expect(fullRes.status).toBe(200);
    expect(fullRes.body.amount).toBe(200000); // ₹2000 in paise, the full total
    expect(fullRes.body.keyId).toBeTruthy();
    expect(mockOrders.get(fullRes.body.razorpayOrderId).partial_payment).toBe(false);

    const scheduledOrder = await createPayableOrder(user.token, product.id);
    const scheduledRes = await request(app).post(`/api/orders/${scheduledOrder.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'scheduled' });
    expect(scheduledRes.status).toBe(200);
    expect(scheduledRes.body.amount).toBe(40000); // 20% of ₹2000 = ₹400, in paise — the mandatory first installment
    const mockRecord = mockOrders.get(scheduledRes.body.razorpayOrderId);
    expect(mockRecord.partial_payment).toBe(true);
    expect(mockRecord.first_payment_min_amount).toBe(40000);
    expect(mockRecord.amount).toBe(200000); // the Razorpay order itself still represents the FULL total

    const stored = await Order.findByPk(scheduledOrder.id, { include: [{ association: 'timeline' }] });
    expect(stored.razorpayOrderId).toBe(scheduledRes.body.razorpayOrderId);
    expect(stored.paymentMethod).toBe('scheduled');
    expect(stored.paymentStatus).toBe('Payment Due'); // not yet marked paid — only verify does that
    // 'scheduled' gets its own distinct "Partial Payment Initiated" wording —
    // 'payment_initiated' (unqualified) is reserved for pay_now.
    expect(stored.timeline.some(t => t.status === 'partial_payment_initiated')).toBe(true);
  });
});

describe('SNE-TC-0932: createRazorpayOrder reuses an existing not-fully-paid Razorpay order', () => {
  it('a second call for the same order returns the same razorpayOrderId with the remaining amount_due, not a fresh order', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id); // total 2000

    const firstCreate = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'scheduled' });
    simulatePayment(firstCreate.body.razorpayOrderId, 40000); // pays exactly the 20% first installment
    await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: firstCreate.body.razorpayOrderId,
        razorpay_payment_id: 'pay_first_a',
        razorpay_signature: validSignature(firstCreate.body.razorpayOrderId, 'pay_first_a'),
        paymentMethod: 'scheduled'
      });

    const secondCreate = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`)
      .send({ paymentMethod: 'scheduled' });
    expect(secondCreate.status).toBe(200);
    expect(secondCreate.body.razorpayOrderId).toBe(firstCreate.body.razorpayOrderId); // same Razorpay order reused
    expect(secondCreate.body.amount).toBe(160000); // remaining 80% = ₹1600, in paise
    // Same razorpayOrderId + correct remaining amount above already proves reuse;
    // mockCreate's call count is shared/cumulative across this whole test file's
    // other describe blocks, so asserting an absolute count here isn't meaningful.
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
    simulatePayment(createRes.body.razorpayOrderId, createRes.body.amount); // full amount paid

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
    // order.status (the top-level tracking badge) must move off 'Pending'
    // once a real payment lands — it used to stay 'Pending' forever until an
    // admin manually touched it, showing "PENDING" right next to a Timeline
    // that already said "Payment Paid".
    expect(res.body.status).toBe('Processing');

    const initiatedCount = res.body.timeline.filter(t => t.status === 'payment_initiated').length;
    const paidCount = res.body.timeline.filter(t => t.status === 'payment_paid').length;
    expect(initiatedCount).toBe(1); // written once, at create time — not duplicated at verify
    expect(paidCount).toBe(1);
  });
});

describe('SNE-TC-0929: verifyRazorpayPayment with a 20% scheduled installment marks Advance Paid, not Paid', () => {
  it('advance reflects the real amount Razorpay reports paid, order stays payable for the remainder', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id); // total 2000
    const createRes = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'scheduled' });
    simulatePayment(createRes.body.razorpayOrderId, createRes.body.amount); // exactly the 20% minimum

    const paymentId = 'pay_test_scheduled_1';
    const res = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: createRes.body.razorpayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature(createRes.body.razorpayOrderId, paymentId),
        paymentMethod: 'scheduled'
      });
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe('Advance Paid');
    expect(res.body.advance).toBe(400);
    expect(res.body.timeline.some(t => t.status === 'partial_payment_paid')).toBe(true);
    expect(res.body.timeline.some(t => t.status === 'remaining_payment_pending' && !t.done)).toBe(true);
    expect(res.body.timeline.some(t => t.status === 'payment_paid')).toBe(false); // not fully settled yet
    expect(res.body.timeline.some(t => t.status === 'full_payment_paid')).toBe(false);
  });
});

describe('SNE-TC-0933: the remaining 80% on a scheduled order can be paid afterwards, reaching Paid', () => {
  it('a partially-paid order stays eligible for payment (the getPaymentIneligibilityReason bug fix) and settles to Paid once amount_due hits 0', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id); // total 2000

    const firstCreate = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'scheduled' });
    simulatePayment(firstCreate.body.razorpayOrderId, firstCreate.body.amount); // 20%
    await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: firstCreate.body.razorpayOrderId,
        razorpay_payment_id: 'pay_first_b',
        razorpay_signature: validSignature(firstCreate.body.razorpayOrderId, 'pay_first_b'),
        paymentMethod: 'scheduled'
      });

    // Would previously 400 with reason "already_paid" purely because paymentStatus
    // was "Advance Paid" — that was the bug this whole redesign started from.
    const secondCreate = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'scheduled' });
    expect(secondCreate.status).toBe(200);
    // Collecting the remainder gets its own distinct wording, not a generic
    // re-use of "Partial Payment Initiated" (which is reserved for a retry
    // of the FIRST installment).
    const afterSecondCreate = await request(app).get(`/api/orders/${order.id}`).set('Authorization', `Bearer ${user.token}`);
    expect(afterSecondCreate.body.timeline.some(t => t.status === 'remaining_payment_initiated')).toBe(true);

    simulatePayment(secondCreate.body.razorpayOrderId, secondCreate.body.amount); // remaining 80%
    const finalRes = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({
        razorpay_order_id: secondCreate.body.razorpayOrderId,
        razorpay_payment_id: 'pay_second',
        razorpay_signature: validSignature(secondCreate.body.razorpayOrderId, 'pay_second'),
        paymentMethod: 'scheduled'
      });
    expect(finalRes.status).toBe(200);
    expect(finalRes.body.paymentStatus).toBe('Paid');
    expect(finalRes.body.advance).toBe(2000); // full total now paid across both installments
    // A scheduled order reaching Paid gets "Full Payment Paid", not the plain
    // "Payment Paid" wording used for an Order Now order.
    expect(finalRes.body.timeline.some(t => t.status === 'full_payment_paid')).toBe(true);
    expect(finalRes.body.timeline.some(t => t.status === 'payment_paid')).toBe(false);
    // The "what's next" placeholder from the first installment is superseded,
    // not left dangling after the order is actually fully paid.
    expect(finalRes.body.timeline.some(t => t.status === 'remaining_payment_pending')).toBe(false);
    expect(finalRes.body.timeline.some(t => t.status === 'ready_to_dispatch' && !t.done)).toBe(true);
  });
});

describe('SNE-TC-0930: verifyRazorpayPayment rejects a replayed verify once the order is fully paid', () => {
  it('a second call after the order is fully settled returns 400 already_paid', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createPayableOrder(user.token, product.id);
    const createRes = await request(app).post(`/api/orders/${order.id}/razorpay/create`).set('Authorization', `Bearer ${user.token}`).send({ paymentMethod: 'pay_now' });
    simulatePayment(createRes.body.razorpayOrderId, createRes.body.amount);
    const paymentId = 'pay_test_replay_1';
    const signature = validSignature(createRes.body.razorpayOrderId, paymentId);
    const verifyBody = { razorpay_order_id: createRes.body.razorpayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature, paymentMethod: 'pay_now' };

    const first = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`).send(verifyBody);
    expect(first.status).toBe(200);
    expect(first.body.paymentStatus).toBe('Paid');

    // The same confirmation arriving twice (a retry after a dropped response, or
    // the webhook landing first) is answered idempotently, not applied again.
    const second = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`).send(verifyBody);
    expect(second.status).toBe(200);
    expect(second.body.paymentStatus).toBe('Paid');
    expect(second.body.timeline.length).toBe(first.body.timeline.length);

    // A DIFFERENT payment on an order that is already fully paid is still refused.
    const otherId = 'pay_test_replay_other';
    const third = await request(app).post(`/api/orders/${order.id}/razorpay/verify`).set('Authorization', `Bearer ${user.token}`)
      .send({ ...verifyBody, razorpay_payment_id: otherId, razorpay_signature: validSignature(createRes.body.razorpayOrderId, otherId) });
    expect(third.status).toBe(400);
    expect(third.body.reason).toBe('already_paid');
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
