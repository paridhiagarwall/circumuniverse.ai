import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { User } from '../models/index.js';
import { notifyPaymentReceived } from '../utils/orderNotifications.js';

const setPrefs = (userId, prefs) => User.update({ notificationPrefs: prefs }, { where: { id: userId } });
const emailsTo = (address) => (globalThis.__sentEmails || []).filter((e) => e.to === address);

beforeEach(() => {
  globalThis.__sentEmails = [];
});

describe('SNE-TC-1340: notificationPrefs.orderUpdates now gates a real order-placed email (#129, #152)', () => {
  it('sends an order-placed email by default (no preference set yet)', async () => {
    const user = await createUser();
    globalThis.__sentEmails = [];
    const product = await seedProduct({ price: 500 });
    const res = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 2 }] });
    expect(res.status).toBe(201);
    const mail = emailsTo(user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toMatch(/order.*placed/i);
    expect(mail[0].text).toContain(product.nameEn);
  });

  it('sends no email once the customer has turned orderUpdates off', async () => {
    const user = await createUser();
    globalThis.__sentEmails = [];
    await setPrefs(user.id, { orderUpdates: false, paymentAlerts: true, smsAlerts: true });
    const product = await seedProduct({ price: 500 });
    const res = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    expect(res.status).toBe(201);
    expect(emailsTo(user.email)).toHaveLength(0);
  });

  it('a failing notification never fails order creation itself', async () => {
    const { sendEmail } = await import('../utils/sendEmail.js');
    sendEmail.mockRejectedValueOnce(new Error('SMTP down'));
    const user = await createUser();
    globalThis.__sentEmails = [];
    const product = await seedProduct({ price: 500 });
    const res = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    expect(res.status).toBe(201);
  });
});

describe('SNE-TC-1341: notificationPrefs.orderUpdates gates a real status-change email', () => {
  it('sends a status-change email when an admin updates the order', async () => {
    const admin = await createUser({ role: 'admin' });
    globalThis.__sentEmails = [];
    const user = await createUser();
    globalThis.__sentEmails = [];
    const product = await seedProduct({ price: 500 });
    const order = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    globalThis.__sentEmails = []; // clear the order-placed email from setup above

    const res = await authed(admin.token)(request(app).put(`/api/orders/${order.body.id}`)).send({ status: 'Processing' });
    expect(res.status).toBe(200);
    const mail = emailsTo(user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toMatch(/processing/i);
  });

  it('sends nothing when the update does not actually change the status', async () => {
    const admin = await createUser({ role: 'admin' });
    globalThis.__sentEmails = [];
    const user = await createUser();
    globalThis.__sentEmails = [];
    const product = await seedProduct({ price: 500 });
    const order = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    globalThis.__sentEmails = [];

    await authed(admin.token)(request(app).put(`/api/orders/${order.body.id}`)).send({ paymentStatus: order.body.paymentStatus });
    expect(emailsTo(user.email)).toHaveLength(0);
  });

  it('sends no email once orderUpdates is off', async () => {
    const admin = await createUser({ role: 'admin' });
    globalThis.__sentEmails = [];
    const user = await createUser();
    globalThis.__sentEmails = [];
    await setPrefs(user.id, { orderUpdates: false });
    const product = await seedProduct({ price: 500 });
    const order = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    globalThis.__sentEmails = [];

    await authed(admin.token)(request(app).put(`/api/orders/${order.body.id}`)).send({ status: 'Processing' });
    expect(emailsTo(user.email)).toHaveLength(0);
  });
});

describe('SNE-TC-1342: notificationPrefs.paymentAlerts gates a real payment-received email', () => {
  it('sends a full-payment email once payOrder completes the payment', async () => {
    const user = await createUser();
    globalThis.__sentEmails = [];
    const product = await seedProduct({ price: 500 });
    const order = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    globalThis.__sentEmails = [];

    const res = await authed(user.token)(request(app).post(`/api/orders/${order.body.id}/pay`)).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(200);
    const mail = emailsTo(user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toMatch(/payment received/i);
    expect(mail[0].subject).not.toMatch(/partial/i);
  });

  it('notifyPaymentReceived(fullyPaid: false) sends the partial-payment wording, not the full one', async () => {
    // payOrder (exercised above) only ever finalizes as fullyPaid: true —
    // the partial case is real for verifyRazorpayPayment's scheduled-order
    // flow (already covered by razorpay.p0.test.js's own Razorpay mocking),
    // so this exercises notifyPaymentReceived's own branch directly instead
    // of duplicating that mock scaffolding here.
    const user = await createUser();
    globalThis.__sentEmails = [];
    await notifyPaymentReceived(user.id, { advance: 200 }, { fullyPaid: false });
    const mail = emailsTo(user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toMatch(/partial payment received/i);
    expect(mail[0].text).toContain('advance payment');
  });

  it('sends no email once paymentAlerts is off', async () => {
    const user = await createUser();
    globalThis.__sentEmails = [];
    await setPrefs(user.id, { paymentAlerts: false });
    const product = await seedProduct({ price: 500 });
    const order = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    globalThis.__sentEmails = [];

    await authed(user.token)(request(app).post(`/api/orders/${order.body.id}/pay`)).send({ paymentMethod: 'pay_now' });
    expect(emailsTo(user.email)).toHaveLength(0);
  });

  it('a failing notification never fails the payment itself', async () => {
    const { sendEmail } = await import('../utils/sendEmail.js');
    const user = await createUser();
    globalThis.__sentEmails = [];
    const product = await seedProduct({ price: 500 });
    const order = await authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    sendEmail.mockRejectedValueOnce(new Error('SMTP down'));

    const res = await authed(user.token)(request(app).post(`/api/orders/${order.body.id}/pay`)).send({ paymentMethod: 'pay_now' });
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe('Paid');
  });
});

describe('order mail is sent in the name of the business the order belongs to', () => {
  it('uses the tenant name, not the platform name', async () => {
    const { createTenant } = await import('./helpers.js');
    const tenant = await createTenant({ name: 'Zeta Traders' });
    const user = await createUser();
    globalThis.__sentEmails = [];
    await notifyPaymentReceived(user.id, { advance: 100, tenantId: tenant.id }, { fullyPaid: true });
    const mail = emailsTo(user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe('Payment received - Zeta Traders');
  });
});
