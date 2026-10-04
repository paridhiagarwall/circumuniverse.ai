import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, Order, Payment, AppSetting, AdminAuditLog } from '../models/index.js';
import { SECRET_MASK } from '../utils/settings.js';

// A scripted gateway: orders it "created", what a customer "paid", refunds asked for.
const gw = vi.hoisted(() => ({ orders: new Map(), clientCreds: [], refunds: [], failRefund: false, seq: 0 }));
vi.mock('../config/razorpay.js', () => ({
  default: (creds) => {
    gw.clientCreds.push(creds?.keyId || null);
    return {
      orders: {
        create: async (p) => { gw.seq += 1; const id = `order_gw_${gw.seq}`; gw.orders.set(id, { id, amount: p.amount, amount_paid: 0, amount_due: p.amount, currency: 'INR' }); return gw.orders.get(id); },
        fetch: async (id) => gw.orders.get(id),
      },
      payments: { refund: async (...args) => { gw.refunds.push(args); if (gw.failRefund) throw new Error('gateway down'); return {}; } },
    };
  },
}));

let n = 0;
const uniq = () => `${Date.now()}${n++}`;
const hmac = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const pay = (gwOrderId, amount) => { const o = gw.orders.get(gwOrderId); o.amount_paid += amount; o.amount_due = o.amount - o.amount_paid; };

const KEY = { razorpayKeyId: 'rzp_test_TenantAKey01', razorpayKeySecret: 'tenant-a-key-secret', razorpayWebhookSecret: 'tenant-a-webhook-secret' };
let A; let ownerA; let custA; let B; let ownerB; let custB;

const seedProduct = async (tenant) => {
  const s = uniq();
  const cat = await Category.create({ slug: `c-${s}`, nameEn: 'C', nameHi: 'सी', tenantId: tenant.id });
  const sub = await Subcategory.create({ slug: `s-${s}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: tenant.id });
  return Product.create({ slug: `p-${s}`, nameEn: 'P', nameHi: 'पी', price: 1000, categoryId: cat.id, subcategoryId: sub.id, tenantId: tenant.id });
};
const placeOrder = async (cust, product) =>
  (await authed(cust.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
const saveKeys = (owner, body) => authed(owner.token)(request(app).put('/api/admin/settings/payments')).send(body);
const startPayment = async (cust, order, method = 'pay_now') => (await authed(cust.token)(request(app).post(`/api/orders/${order.id}/razorpay/create`)).send({ paymentMethod: method }));
const verify = (cust, order, gwOrderId, paymentId, secret, method = 'pay_now') =>
  authed(cust.token)(request(app).post(`/api/orders/${order.id}/razorpay/verify`)).send({
    razorpay_order_id: gwOrderId, razorpay_payment_id: paymentId, razorpay_signature: hmac(`${gwOrderId}|${paymentId}`, secret), paymentMethod: method,
  });
const webhook = (slug, event, secret, signatureOverride) => {
  const raw = JSON.stringify(event);
  return request(app).post(`/api/payments/razorpay/webhook/${slug}`).set('Content-Type', 'application/json')
    .set('X-Razorpay-Signature', signatureOverride ?? hmac(raw, secret)).send(raw);
};
const captured = (gwOrderId, paymentId) => ({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId, order_id: gwOrderId, status: 'captured' } } } });

beforeAll(async () => {
  A = await createTenant({ name: 'Pay Alpha' }); B = await createTenant({ name: 'Pay Beta' });
  ownerA = await createUserIn(A.id, { role: 'owner' }); custA = await createUserIn(A.id);
  ownerB = await createUserIn(B.id, { role: 'owner' }); custB = await createUserIn(B.id);
  await saveKeys(ownerA, KEY);
});
beforeEach(() => { gw.clientCreds.length = 0; gw.refunds.length = 0; gw.failRefund = false; });

describe('payment settings: secrets are encrypted and never shown', () => {
  it('stores keys encrypted, masks them in every response, and keeps them when the mask is sent back', async () => {
    const res = await saveKeys(ownerB, KEY);
    expect(res.status).toBe(200);
    expect(res.body.value).toMatchObject({ razorpayKeyId: KEY.razorpayKeyId, razorpayKeySecret: SECRET_MASK, razorpayWebhookSecret: SECRET_MASK });
    const stored = (await AppSetting.findOne({ where: { tenantId: B.id, key: 'payments' } })).value;
    expect(JSON.stringify(stored)).not.toContain(KEY.razorpayKeySecret);
    expect(JSON.stringify(stored)).not.toContain(KEY.razorpayWebhookSecret);
    expect(stored.razorpayKeySecret.startsWith('v1:')).toBe(true);
    const shown = await authed(ownerB.token)(request(app).get('/api/admin/settings'));
    expect(shown.body.values.payments).toMatchObject({ razorpayKeyId: KEY.razorpayKeyId, razorpayKeySecret: SECRET_MASK });
    expect(JSON.stringify(shown.body)).not.toContain(KEY.razorpayKeySecret);
    const again = await saveKeys(ownerB, { razorpayKeyId: KEY.razorpayKeyId, razorpayKeySecret: SECRET_MASK, razorpayWebhookSecret: SECRET_MASK });
    expect(again.status).toBe(200);
    expect((await AppSetting.findOne({ where: { tenantId: B.id, key: 'payments' } })).value.razorpayKeySecret).toBe(stored.razorpayKeySecret);
  });

  it('validates the key id format and requires key id and secret together; null clears a secret', async () => {
    expect((await saveKeys(ownerB, { ...KEY, razorpayKeyId: 'not-a-key' })).status).toBe(400);
    expect((await saveKeys(ownerB, { ...KEY, razorpayKeySecret: 'short' })).status).toBe(400);
    expect((await saveKeys(ownerB, { razorpayKeyId: KEY.razorpayKeyId, razorpayKeySecret: null, razorpayWebhookSecret: SECRET_MASK })).status).toBe(400);
    expect((await saveKeys(ownerB, { razorpayKeyId: '', razorpayKeySecret: null, razorpayWebhookSecret: null })).status).toBe(200);
    expect((await AppSetting.findOne({ where: { tenantId: B.id, key: 'payments' } })).value.razorpayKeySecret).toBe('');
    await saveKeys(ownerB, KEY);
  });

  it('is limited to people who may change settings, and each workspace has its own', async () => {
    expect((await saveKeys(custA, KEY)).status).toBe(403);
    const viewer = await createUserIn(A.id, { role: 'viewer' });
    expect((await saveKeys(viewer, KEY)).status).toBe(403);
    const otherView = await authed(ownerB.token)(request(app).get('/api/admin/settings'));
    const t = await createTenant();
    const owner = await createUserIn(t.id, { role: 'owner' });
    const blank = await authed(owner.token)(request(app).get('/api/admin/settings'));
    expect(blank.body.values.payments.razorpayKeyId).toBe('');
    expect(otherView.body.values.payments.razorpayKeyId).toBe(KEY.razorpayKeyId);
  });

  it('refuses to save secrets when secure storage is not configured, and records only field names in the audit log', async () => {
    const saved = process.env.APP_ENCRYPTION_KEY;
    delete process.env.APP_ENCRYPTION_KEY;
    const res = await saveKeys(ownerB, { ...KEY, razorpayKeySecret: 'a-brand-new-secret-value' });
    process.env.APP_ENCRYPTION_KEY = saved;
    expect(res.status).toBe(503);
    const logs = await AdminAuditLog.findAll({ where: { tenantId: A.id, action: 'update_setting' } });
    expect(JSON.stringify(logs.map((l) => l.details))).not.toContain(KEY.razorpayKeySecret);
  });
});

describe('a business pays into its own gateway account, never the platform', () => {
  it('without its own keys a workspace cannot take online payment, and nothing is created at the gateway', async () => {
    const t = await createTenant();
    const cust = await createUserIn(t.id);
    const order = await placeOrder(cust, await seedProduct(t));
    const res = await startPayment(cust, order);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PAYMENTS_NOT_CONFIGURED');
    expect(gw.orders.size).toBe(gw.seq); // no new gateway order beyond earlier tests
    expect(gw.clientCreds).toEqual([]);
  });

  it("uses the workspace's own key id, and a signature made with the platform secret is rejected", async () => {
    const order = await placeOrder(custA, await seedProduct(A));
    const created = await startPayment(custA, order);
    expect(created.status).toBe(200);
    expect(created.body.keyId).toBe(KEY.razorpayKeyId);
    expect(gw.clientCreds).toContain(KEY.razorpayKeyId);
    pay(created.body.razorpayOrderId, created.body.amount);
    const wrong = await verify(custA, order, created.body.razorpayOrderId, `pay_${uniq()}`, process.env.RAZORPAY_KEY_SECRET);
    expect(wrong.status).toBe(400);
    const ok = await verify(custA, order, created.body.razorpayOrderId, `pay_${uniq()}`, KEY.razorpayKeySecret);
    expect(ok.status).toBe(200);
    expect(ok.body.paymentStatus).toBe('Paid');
  });
});

describe('Razorpay webhook', () => {
  const orderWithGateway = async () => {
    const order = await placeOrder(custA, await seedProduct(A));
    const created = await startPayment(custA, order);
    return { order, gwOrderId: created.body.razorpayOrderId, amount: created.body.amount };
  };

  it('refuses a bad signature, an unknown workspace, and a workspace with no webhook secret', async () => {
    const { gwOrderId } = await orderWithGateway();
    const ev = captured(gwOrderId, `pay_${uniq()}`);
    expect((await webhook(A.slug, ev, KEY.razorpayWebhookSecret, 'deadbeef')).status).toBe(400);
    expect((await webhook(A.slug, ev, 'some-other-secret')).status).toBe(400);
    expect((await webhook('no-such-workspace', ev, KEY.razorpayWebhookSecret)).status).toBe(404);
    const t = await createTenant();
    expect((await webhook(t.slug, ev, KEY.razorpayWebhookSecret)).status).toBe(404);
  });

  it('marks the order paid when the customer never came back, and records the payment', async () => {
    const { order, gwOrderId, amount } = await orderWithGateway();
    pay(gwOrderId, amount);
    const paymentId = `pay_${uniq()}`;
    const res = await webhook(A.slug, captured(gwOrderId, paymentId), KEY.razorpayWebhookSecret);
    expect(res.status).toBe(200);
    expect(res.body.duplicate).toBe(false);
    const fresh = await Order.findByPk(order.id);
    expect(fresh.paymentStatus).toBe('Paid');
    const p = await Payment.findOne({ where: { providerPaymentId: paymentId } });
    expect(p).toMatchObject({ orderId: order.id, tenantId: A.id, amount, status: 'captured', source: 'webhook' });
  });

  it('is idempotent: a repeated webhook, then the browser callback, change nothing more', async () => {
    const { order, gwOrderId, amount } = await orderWithGateway();
    pay(gwOrderId, amount);
    const paymentId = `pay_${uniq()}`;
    await webhook(A.slug, captured(gwOrderId, paymentId), KEY.razorpayWebhookSecret);
    const before = (await authed(custA.token)(request(app).get(`/api/orders/${order.id}`))).body.timeline.length;
    const again = await webhook(A.slug, captured(gwOrderId, paymentId), KEY.razorpayWebhookSecret);
    expect(again.body.duplicate).toBe(true);
    const late = await verify(custA, order, gwOrderId, paymentId, KEY.razorpayKeySecret);
    expect(late.status).toBe(200);
    expect(late.body.paymentStatus).toBe('Paid');
    const after = (await authed(custA.token)(request(app).get(`/api/orders/${order.id}`))).body.timeline.length;
    expect(after).toBe(before);
    expect(await Payment.count({ where: { providerPaymentId: paymentId } })).toBe(1);
  });

  it('handles the webhook arriving after the browser callback', async () => {
    const { order, gwOrderId, amount } = await orderWithGateway();
    pay(gwOrderId, amount);
    const paymentId = `pay_${uniq()}`;
    expect((await verify(custA, order, gwOrderId, paymentId, KEY.razorpayKeySecret)).status).toBe(200);
    const res = await webhook(A.slug, captured(gwOrderId, paymentId), KEY.razorpayWebhookSecret);
    expect(res.body.duplicate).toBe(true);
    expect(await Payment.count({ where: { providerPaymentId: paymentId } })).toBe(1);
  });

  it('two confirmations racing apply the payment exactly once', async () => {
    const { order, gwOrderId, amount } = await orderWithGateway();
    pay(gwOrderId, amount);
    const paymentId = `pay_${uniq()}`;
    const results = await Promise.all([
      verify(custA, order, gwOrderId, paymentId, KEY.razorpayKeySecret),
      webhook(A.slug, captured(gwOrderId, paymentId), KEY.razorpayWebhookSecret),
      verify(custA, order, gwOrderId, paymentId, KEY.razorpayKeySecret),
    ]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(await Payment.count({ where: { providerPaymentId: paymentId } })).toBe(1);
    expect((await Order.findByPk(order.id)).paymentStatus).toBe('Paid');
  });

  it('settles a scheduled order in two webhook payments with distinct payment ids', async () => {
    const order = await placeOrder(custA, await seedProduct(A));
    const created = await startPayment(custA, order, 'scheduled');
    const gwOrderId = created.body.razorpayOrderId;
    pay(gwOrderId, created.body.amount);
    await webhook(A.slug, captured(gwOrderId, `pay_${uniq()}`), KEY.razorpayWebhookSecret);
    expect((await Order.findByPk(order.id)).paymentStatus).toBe('Advance Paid');
    const rest = gw.orders.get(gwOrderId).amount_due;
    pay(gwOrderId, rest);
    await webhook(A.slug, captured(gwOrderId, `pay_${uniq()}`), KEY.razorpayWebhookSecret);
    expect((await Order.findByPk(order.id)).paymentStatus).toBe('Paid');
    const payments = await Payment.findAll({ where: { orderId: order.id }, order: [['createdAt', 'ASC']] });
    expect(payments.map((p) => p.amount)).toEqual([created.body.amount, rest]);
  });

  it('records a failed attempt without touching the order, and ignores events it does not handle', async () => {
    const { order, gwOrderId } = await orderWithGateway();
    const failedId = `pay_${uniq()}`;
    const failed = await webhook(A.slug, { event: 'payment.failed', payload: { payment: { entity: { id: failedId, order_id: gwOrderId, error_description: 'card declined' } } } }, KEY.razorpayWebhookSecret);
    expect(failed.status).toBe(200);
    expect((await Payment.findOne({ where: { providerPaymentId: failedId } })).status).toBe('failed');
    expect((await Order.findByPk(order.id)).paymentStatus).not.toBe('Paid');
    const other = await webhook(A.slug, { event: 'subscription.activated', payload: {} }, KEY.razorpayWebhookSecret);
    expect(other.body.ignored).toBe(true);
  });

  it('ignores an order id that does not belong to this workspace', async () => {
    const orderB = await placeOrder(custB, await seedProduct(B));
    const createdB = await startPayment(custB, orderB);
    // B has no keys of its own here (never saved), so use a gateway order id directly on B's order
    await Order.update({ razorpayOrderId: 'order_gw_b_only' }, { where: { id: orderB.id } });
    gw.orders.set('order_gw_b_only', { id: 'order_gw_b_only', amount: 100000, amount_paid: 100000, amount_due: 0, currency: 'INR' });
    const res = await webhook(A.slug, captured('order_gw_b_only', `pay_${uniq()}`), KEY.razorpayWebhookSecret);
    expect(res.status).toBe(200);
    expect(res.body.ignored).toBe(true);
    expect((await Order.findByPk(orderB.id)).paymentStatus).not.toBe('Paid');
    expect(createdB.status).toBe(200); // B has its own keys too; the point is A's webhook cannot touch B's order
  });

  it('does not reopen an order that was cancelled; it records the money so it can be refunded', async () => {
    const { order, gwOrderId, amount } = await orderWithGateway();
    await Order.update({ status: 'Cancelled' }, { where: { id: order.id } });
    pay(gwOrderId, amount);
    const paymentId = `pay_${uniq()}`;
    const res = await webhook(A.slug, captured(gwOrderId, paymentId), KEY.razorpayWebhookSecret);
    expect(res.status).toBe(200);
    const fresh = await Order.findByPk(order.id);
    expect(fresh.status).toBe('Cancelled');
    expect(fresh.paymentStatus).not.toBe('Paid');
    const p = await Payment.findOne({ where: { providerPaymentId: paymentId } });
    expect(p.note).toMatch(/refund/i);
    expect(await AdminAuditLog.count({ where: { tenantId: A.id, action: 'payment_after_close', targetId: order.id } })).toBe(1);
  });

  it('reports a transient failure as 500 so the gateway retries', async () => {
    const { gwOrderId } = await orderWithGateway();
    gw.orders.delete(gwOrderId); // the gateway cannot find the order when we look it up
    const res = await webhook(A.slug, captured(gwOrderId, `pay_${uniq()}`), KEY.razorpayWebhookSecret);
    expect(res.status).toBe(500);
  });
});

describe('refunds', () => {
  const paidCancelledOrder = async () => {
    const order = await placeOrder(custA, await seedProduct(A));
    const created = await startPayment(custA, order);
    pay(created.body.razorpayOrderId, created.body.amount);
    await verify(custA, order, created.body.razorpayOrderId, `pay_${uniq()}`, KEY.razorpayKeySecret);
    await Order.update({ status: 'Cancelled' }, { where: { id: order.id } });
    return order;
  };
  const refund = (order, body = {}) => authed(ownerA.token)(request(app).post(`/api/orders/${order.id}/refund`)).send(body);

  it('two simultaneous refund requests refund once; the other is told it is already in progress or done', async () => {
    const order = await paidCancelledOrder();
    const [a, b] = await Promise.all([refund(order), refund(order)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(gw.refunds.length).toBe(1);
    expect((await Order.findByPk(order.id)).paymentStatus).toBe('Refunded');
    expect((await refund(order)).status).toBeGreaterThanOrEqual(400);
    expect(gw.refunds.length).toBe(1);
  });

  it('a gateway failure leaves the order refundable again and does not mark it refunded', async () => {
    const order = await paidCancelledOrder();
    const before = (await Order.findByPk(order.id)).paymentStatus;
    gw.failRefund = true;
    expect((await refund(order)).status).toBe(500);
    expect((await Order.findByPk(order.id)).paymentStatus).toBe(before);
    gw.failRefund = false;
    expect((await refund(order)).status).toBe(200);
    expect(gw.refunds.length).toBe(2);
  });

  it('cannot refund more than was paid, and cannot refund through another workspace', async () => {
    const order = await paidCancelledOrder();
    expect((await refund(order, { amount: 99999999 })).status).toBe(400);
    expect((await authed(ownerB.token)(request(app).post(`/api/orders/${order.id}/refund`)).send({})).status).toBe(404);
  });
});
