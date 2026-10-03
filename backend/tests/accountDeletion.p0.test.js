import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed, STRONG_PASSWORD } from './helpers.js';
import { User, Order, CartItem, WishlistItem, SavedAddress, Review, Session, DeletedAccount, OrderMessage } from '../models/index.js';

// Retention is a global owner setting; override it for this worker only so
// other test files are never affected (see freightLoyalty.p0.test.js).
const overrides = vi.hoisted(() => ({}));
vi.mock('../utils/settings.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, getSetting: async (key) => (overrides[key] ? { ...real.defaultsFor(key), ...overrides[key] } : real.getSetting(key)) };
});
beforeEach(() => { for (const k of Object.keys(overrides)) delete overrides[k]; });

const del = (user, password = STRONG_PASSWORD) => authed(user.token)(request(app).post('/api/account/delete')).send({ password });

const withData = async () => {
  const customer = await createUser();
  const product = await seedProduct({ price: 500 });
  const placed = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
  await Order.update({ status: 'Delivered' }, { where: { id: placed.id } });
  await CartItem.create({ userId: customer.id, productId: product.id, type: 'product', nameEn: 'x', price: 1, qty: 1, orderType: 'now' });
  await WishlistItem.create({ userId: customer.id, productId: product.id });
  await SavedAddress.create({ userId: customer.id, name: 'R', mobile: '9876543210', country: 'IN', city: 'Noida', pincode: '201309', address: 'Plot 5' });
  await Review.create({ userId: customer.id, productId: product.id, rating: 5, comment: 'nice' });
  await OrderMessage.create({ orderId: placed.id, senderId: customer.id, senderRole: 'customer', body: 'private question' });
  return { customer, order: placed };
};

describe('SNE-TC-1560: account deletion (#96)', () => {
  it('is disabled until the owner sets a retention period', async () => {
    const { customer } = await withData();
    const res = await del(customer);
    expect(res.status).toBe(403);
    expect((await User.findByPk(customer.id)).name).not.toBe('Deleted user');
  });

  it('requires the correct password', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const { customer } = await withData();
    // 403, not 401: a 401 makes the frontend sign the user out instead of showing the message.
    expect((await del(customer, 'wrong-password')).status).toBe(403);
    expect((await del(customer, '')).status).toBe(403);
    expect((await User.findByPk(customer.id)).name).not.toBe('Deleted user');
  });

  it('anonymises the user, erases personal data, keeps the order, and records the purge date', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const { customer, order } = await withData();
    const before = await User.findByPk(customer.id);
    const res = await del(customer);
    expect(res.status).toBe(200);

    const user = await User.findByPk(customer.id);
    expect(user.name).toBe('Deleted user');
    expect(user.email).toBe(`deleted-${customer.id}@deleted.invalid`);
    expect(user.email).not.toBe(before.email);
    expect(user.phone).not.toBe(before.phone);
    expect(user.address).toBeNull();
    expect(user.notificationPrefs).toBeNull();

    for (const model of [CartItem, WishlistItem, SavedAddress, Review, Session]) {
      expect(await model.count({ where: { userId: customer.id } })).toBe(0);
    }
    expect(await OrderMessage.count({ where: { senderId: customer.id } })).toBe(0);
    expect(await Order.count({ where: { id: order.id, userId: customer.id } })).toBe(1);

    const marker = await DeletedAccount.findByPk(customer.id);
    const years = (new Date(marker.purgeAfter).getFullYear()) - (new Date(marker.deletedAt).getFullYear());
    expect(years).toBe(8);
  });

  it('locks the account: old token stops working and the old credentials cannot log in', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const { customer } = await withData();
    const email = (await User.findByPk(customer.id)).email;
    await del(customer);
    expect((await authed(customer.token)(request(app).get('/api/auth/me'))).status).toBe(401);
    const login = await request(app).post('/api/auth/login').send({ email, password: STRONG_PASSWORD });
    expect(login.status).toBe(401);
    expect((await del(customer)).status).toBe(401);
  });

  it('refuses while an order is still in progress, or a cancelled order still awaits a refund', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const { customer, order } = await withData();
    await Order.update({ status: 'Processing' }, { where: { id: order.id } });
    const active = await del(customer);
    expect(active.status).toBe(400);
    expect(active.body.message).toMatch(/in progress/);

    await Order.update({ status: 'Cancelled', advance: 500, paymentStatus: 'Paid' }, { where: { id: order.id } });
    const refund = await del(customer);
    expect(refund.status).toBe(400);
    expect(refund.body.message).toMatch(/refund/);

    await Order.update({ paymentStatus: 'Refunded' }, { where: { id: order.id } });
    expect((await del(customer)).status).toBe(200);
  });

  it('never deletes an admin account, and needs login', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const admin = await createUser({ role: 'admin' });
    expect((await del(admin)).status).toBe(403);
    expect((await request(app).post('/api/account/delete').send({ password: 'x' })).status).toBe(401);
  });

  it('frees the email and phone for a new registration', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const { customer } = await withData();
    const original = await User.findByPk(customer.id);
    await del(customer);
    const again = await request(app).post('/api/auth/register').send({ name: 'New Person', email: original.email, phone: original.phone, password: STRONG_PASSWORD });
    expect(again.status).toBe(201);
  });

  it('exposes only whether deletion exists and the retention years publicly, never the raw retention setting', async () => {
    overrides.retention = { orderRecordYears: 8 };
    const res = await request(app).get('/api/settings/public');
    expect(res.body.accountDeletion).toEqual({ enabled: true, orderRecordYears: 8 });
    expect(res.body.retention).toBeUndefined();
  });
});
