import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed, createUser, seedProduct } from './helpers.js';
import { Category, Subcategory, Product, ProductStock, StockMovement, Order, Quotation, Timeline, TenantMembership } from '../models/index.js';

let n = 0;
const uniq = () => `${Date.now()}${n++}`;

const workspace = async () => {
  const t = await createTenant();
  const admin = await createUserIn(t.id, { role: 'admin' });
  const cat = await Category.create({ slug: `c-${uniq()}`, nameEn: 'C', nameHi: 'सी', tenantId: t.id });
  const sub = await Subcategory.create({ slug: `s-${uniq()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: t.id });
  const product = await Product.create({ slug: `p-${uniq()}`, nameEn: 'Last One', nameHi: 'लास्ट', price: 100, categoryId: cat.id, subcategoryId: sub.id, tenantId: t.id });
  return { t, admin, product };
};
const buy = (user, productId, qty = 1, extra = {}) =>
  authed(user.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId, qty }], ...extra });

describe('concurrent orders and stock', () => {
  it('two customers buying the last unit: exactly one wins, stock is never negative', async () => {
    const { t, product } = await workspace();
    await ProductStock.create({ productId: product.id, quantity: 1, tenantId: t.id });
    const [a, b] = await Promise.all([createUserIn(t.id), createUserIn(t.id)]);
    const results = await Promise.all([buy(a, product.id), buy(b, product.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect((await ProductStock.findByPk(product.id)).quantity).toBe(0);
    expect(await StockMovement.count({ where: { productId: product.id, reason: 'order' } })).toBe(1);
    expect(await Order.count({ where: { tenantId: t.id } })).toBe(1);
  });

  it('twelve buyers for five units: exactly five orders, the rest refused, ledger matches', async () => {
    const { t, product } = await workspace();
    await ProductStock.create({ productId: product.id, quantity: 5, tenantId: t.id });
    const buyers = await Promise.all(Array.from({ length: 12 }, () => createUserIn(t.id)));
    const results = await Promise.all(buyers.map((u) => buy(u, product.id)));
    expect(results.filter((r) => r.status === 201).length).toBe(5);
    expect(results.filter((r) => r.status === 400).length).toBe(7);
    expect((await ProductStock.findByPk(product.id)).quantity).toBe(0);
    const moves = await StockMovement.findAll({ where: { productId: product.id } });
    expect(moves.reduce((s, m) => s + m.delta, 0)).toBe(-5);
    expect(await Order.count({ where: { tenantId: t.id } })).toBe(5);
  });

  it('a larger order that does not fit is refused whole, and leaves stock for a smaller one', async () => {
    const { t, product } = await workspace();
    await ProductStock.create({ productId: product.id, quantity: 3, tenantId: t.id });
    const [a, b] = await Promise.all([createUserIn(t.id), createUserIn(t.id)]);
    const [big, small] = await Promise.all([buy(a, product.id, 5), buy(b, product.id, 2)]);
    expect(big.status).toBe(400);
    expect(small.status).toBe(201);
    expect((await ProductStock.findByPk(product.id)).quantity).toBe(1);
  });

  it('the same order request sent twice at once creates one order', async () => {
    const { t, product } = await workspace();
    const u = await createUserIn(t.id);
    const key = `idem-${uniq()}`;
    const results = await Promise.all([buy(u, product.id, 1, { idempotencyKey: key }), buy(u, product.id, 1, { idempotencyKey: key }), buy(u, product.id, 1, { idempotencyKey: key })]);
    expect(await Order.count({ where: { userId: u.id } })).toBe(1);
    expect(results.every((r) => [200, 201].includes(r.status)), JSON.stringify(results.map((r) => r.status))).toBe(true);
    const ids = new Set(results.map((r) => r.body.id));
    expect(ids.size).toBe(1);
  });

  it('an admin changing stock while customers order keeps the ledger consistent with the count', async () => {
    const { t, admin, product } = await workspace();
    await ProductStock.create({ productId: product.id, quantity: 10, tenantId: t.id });
    const buyers = await Promise.all(Array.from({ length: 4 }, () => createUserIn(t.id)));
    await Promise.all([
      ...buyers.map((u) => buy(u, product.id)),
      authed(admin.token)(request(app).put(`/api/admin/stock/${product.id}`)).send({ quantity: 10 }),
    ]);
    const stock = (await ProductStock.findByPk(product.id)).quantity;
    const moves = await StockMovement.findAll({ where: { productId: product.id } });
    expect(stock).toBeGreaterThanOrEqual(0);
    expect(stock).toBeLessThanOrEqual(10);
    // every unit that left is accounted for by an order movement
    expect(moves.filter((m) => m.reason === 'order').length).toBe(await Order.count({ where: { tenantId: t.id } }));
  });
});

describe('concurrent quotation, role and status changes', () => {
  it('accepting the same quotation twice at once takes effect once', async () => {
    const { t, admin } = await workspace();
    const cust = await createUserIn(t.id);
    const order = (await authed(cust.token)(request(app).post('/api/orders')).send({ orderType: 'later', items: [{ type: 'custom', nameEn: 'Special bracket', qty: 2 }] })).body;
    const item = order.items[0];
    const q = await authed(admin.token)(request(app).post(`/api/orders/${order.id}/items/${item.id}/quotations`)).send({ quotedAmount: 500 });
    expect(q.status).toBe(201);
    const accept = () => authed(cust.token)(request(app).post(`/api/orders/${order.id}/items/${item.id}/quotations/${q.body.quotation.id}/accept`)).send({});
    const results = await Promise.all([accept(), accept()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    const accepted = await Quotation.count({ where: { id: q.body.quotation.id, status: 'Accepted' } });
    expect(accepted).toBe(1);
    expect(await Timeline.count({ where: { orderId: order.id, status: 'quotation_accepted' } })).toBeLessThanOrEqual(1);
  });

  it('two admins changing the same role at once leave one valid role, never a broken membership', async () => {
    const t = await createTenant();
    const a1 = await createUserIn(t.id, { role: 'admin' });
    const a2 = await createUserIn(t.id, { role: 'admin' });
    const target = await createUserIn(t.id, { role: 'customer' });
    const set = (who, role) => authed(who.token)(request(app).put(`/api/admin/users/${target.id}/role`)).send({ role });
    const results = await Promise.all([set(a1, 'sales'), set(a2, 'inventory'), set(a1, 'viewer')]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    const m = await TenantMembership.findAll({ where: { userId: target.id } });
    expect(m.length).toBe(1);
    expect(['sales', 'inventory', 'viewer']).toContain(m[0].role);
  });

  it('two admins applying different statuses to one order leave a status the rules allow', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct();
    const order = (await buy(customer, product.id)).body;
    const put = (status) => authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status });
    await Promise.all([put('Processing'), put('Cancelled'), put('Failed')]);
    const final = (await Order.findByPk(order.id)).status;
    expect(['Processing', 'Cancelled', 'Failed']).toContain(final);
    // restocking on cancel happened at most once
    expect(await StockMovement.count({ where: { orderId: order.id, reason: 'cancel' } })).toBeLessThanOrEqual(1);
  });
});
