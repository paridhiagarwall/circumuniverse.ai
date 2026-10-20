import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order, Product, ProductStock, StockMovement } from '../models/index.js';

// The cancellation window is a global owner setting shared with other test
// files; override it for this worker only instead of writing the real row.
const overrides = vi.hoisted(() => ({}));
vi.mock('../utils/settings.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, getSetting: async (key) => (overrides[key] ? { ...real.defaultsFor(key), ...overrides[key] } : real.getSetting(key)) };
});
beforeEach(() => { for (const k of Object.keys(overrides)) delete overrides[k]; });

const order = (user, productId, qty = 1) =>
  request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId, qty }] });

const track = async (admin, productId, quantity, lowStockThreshold = null) =>
  authed(admin.token)(request(app).put(`/api/admin/stock/${productId}`)).send({ quantity, lowStockThreshold });

const qtyOf = async (productId) => (await ProductStock.findByPk(productId))?.quantity;

describe('SNE-TC-1580: stock tracking (#156, #157, #162)', () => {
  it('leaves an untracked product exactly as before: no stock row, no ledger entry, order succeeds', async () => {
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    const res = await order(customer, product.id, 5);
    expect(res.status).toBe(201);
    expect(await ProductStock.count({ where: { productId: product.id } })).toBe(0);
    expect(await StockMovement.count({ where: { productId: product.id } })).toBe(0);
  });

  it('takes stock when an order is placed and records it in the ledger', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 10);
    const res = await order(customer, product.id, 3);
    expect(res.status).toBe(201);
    expect(await qtyOf(product.id)).toBe(7);
    const moves = await StockMovement.findAll({ where: { productId: product.id, orderId: res.body.id } });
    expect(moves.map((m) => [m.delta, m.reason])).toEqual([[-3, 'order']]);
  });

  it('refuses more than is left, says how many are left, and changes nothing (no order, no stock change)', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 2);
    const before = await Order.count({ where: { userId: customer.id } });
    const res = await order(customer, product.id, 5);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Only 2 left/);
    expect(await qtyOf(product.id)).toBe(2);
    expect(await Order.count({ where: { userId: customer.id } })).toBe(before);
  });

  it('flags the product out of stock when the last unit is taken, and refuses the next order', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 2);
    expect((await order(customer, product.id, 2)).status).toBe(201);
    expect((await Product.findByPk(product.id)).inStock).toBe(false);
    const next = await order(customer, product.id, 1);
    expect(next.status).toBe(400);
    expect(next.body.message).toMatch(/out of stock/i);
  });

  it('never oversells under concurrent orders for the last units', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 3);
    // One customer on purpose: the popular-product test ranks products by distinct
    // buyers across the whole shared database, so many buyers of one product here
    // would outrank the product that test creates.
    const customer = await createUser();
    const results = await Promise.all(Array.from({ length: 6 }, () => order(customer, product.id, 1)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 400)).toHaveLength(3);
    expect(await qtyOf(product.id)).toBe(0);
    const total = (await StockMovement.findAll({ where: { productId: product.id } })).reduce((s, m) => s + m.delta, 0);
    expect(total).toBe(0); // +3 admin adjustment, -3 for the three orders that got stock
  });

  it('counts the same product on two lines of one order together', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 3);
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`).send({
      orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 2 }, { type: 'product', productId: product.id, qty: 2 }]
    });
    expect(res.status).toBe(400);
    expect(await qtyOf(product.id)).toBe(3);
  });

  it('gives stock back once when an order is cancelled (admin or customer), and never twice', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 5);
    const placed = (await order(customer, product.id, 2)).body;
    expect(await qtyOf(product.id)).toBe(3);

    await authed(admin.token)(request(app).put(`/api/orders/${placed.id}`)).send({ status: 'Cancelled' });
    expect(await qtyOf(product.id)).toBe(5);
    await authed(admin.token)(request(app).put(`/api/orders/${placed.id}`)).send({ status: 'Cancelled' });
    await authed(admin.token)(request(app).put(`/api/orders/${placed.id}`)).send({ status: 'Pending' });
    await authed(admin.token)(request(app).put(`/api/orders/${placed.id}`)).send({ status: 'Cancelled' });
    expect(await qtyOf(product.id)).toBe(5);

    overrides.cancellation = { windowHours: 24 };
    const second = (await order(customer, product.id, 1)).body;
    expect(await qtyOf(product.id)).toBe(4);
    expect((await authed(customer.token)(request(app).post(`/api/orders/${second.id}/cancel`))).status).toBe(200);
    expect(await qtyOf(product.id)).toBe(5);
  });

  it('puts a cancelled order back in stock for sale again', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 1);
    const placed = (await order(customer, product.id, 1)).body;
    expect((await Product.findByPk(product.id)).inStock).toBe(false);
    await authed(admin.token)(request(app).put(`/api/orders/${placed.id}`)).send({ status: 'Cancelled' });
    expect((await Product.findByPk(product.id)).inStock).toBe(true);
  });

  it('admin sets stock: admin-only, validated, ledgered, and blank stops tracking', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 500 });
    expect((await authed(user.token)(request(app).put(`/api/admin/stock/${product.id}`)).send({ quantity: 5 })).status).toBe(403);
    for (const bad of [-1, 1.5, 'abc', 2000000]) {
      expect((await track(admin, product.id, bad)).status, String(bad)).toBe(400);
    }
    expect((await track(admin, product.id, 5, -2)).status).toBe(400);
    expect((await authed(admin.token)(request(app).put('/api/admin/stock/nope')).send({ quantity: 1 })).status).toBe(404);

    expect((await track(admin, product.id, 8)).status).toBe(200);
    expect((await track(admin, product.id, 5)).status).toBe(200);
    const deltas = (await StockMovement.findAll({ where: { productId: product.id, reason: 'adjust' }, order: [['createdAt', 'ASC']] })).map((m) => m.delta);
    expect(deltas).toEqual([8, -3]);
    expect((await authed(admin.token)(request(app).get('/api/admin/stock'))).body[product.id]).toEqual({ quantity: 5, lowStockThreshold: null });

    expect((await track(admin, product.id, null)).status).toBe(200);
    expect(await ProductStock.count({ where: { productId: product.id } })).toBe(0);
  });

  it('setting stock to 0 marks the product out of stock and above 0 puts it back', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    await track(admin, product.id, 0);
    expect((await Product.findByPk(product.id)).inStock).toBe(false);
    await track(admin, product.id, 4);
    expect((await Product.findByPk(product.id)).inStock).toBe(true);
  });

  it('lists out-of-stock and at-or-below-threshold tracked products, admin only, ignoring healthy and untracked ones', async () => {
    const admin = await createUser({ role: 'admin' });
    const low = await seedProduct({ price: 500 });
    const out = await seedProduct({ price: 500 });
    const healthy = await seedProduct({ price: 500 });
    const untracked = await seedProduct({ price: 500 });
    await track(admin, low.id, 3, 5);
    await track(admin, out.id, 0);
    await track(admin, healthy.id, 50, 5);

    const res = await authed(admin.token)(request(app).get('/api/admin/low-stock'));
    expect(res.status).toBe(200);
    const ids = res.body.products.map((p) => p.productId);
    expect(ids).toEqual(expect.arrayContaining([low.id, out.id]));
    expect(ids).not.toContain(healthy.id);
    expect(ids).not.toContain(untracked.id);
    expect(ids.indexOf(out.id)).toBeLessThan(ids.indexOf(low.id));

    const user = await createUser();
    expect((await authed(user.token)(request(app).get('/api/admin/low-stock'))).status).toBe(403);
  });

  it('refuses to track stock on a service listing', async () => {
    const admin = await createUser({ role: 'admin' });
    const service = await seedProduct({ price: 500, type: 'service' });
    const res = await track(admin, service.id, 10);
    expect(res.status).toBe(400);
    expect(await ProductStock.count({ where: { productId: service.id } })).toBe(0);
  });
});
