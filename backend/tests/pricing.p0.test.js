import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, ProductPriceTier, CustomerPrice, Order, OrderItem, AdminAuditLog } from '../models/index.js';
import { unitPriceFor } from '../utils/pricing.js';

const TIERS = [{ minQty: 10, unitPrice: 90 }, { minQty: 50, unitPrice: 80 }];

describe('pricing rules (precedence)', () => {
  it('uses the normal price with no break and no agreed price', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 1 })).toEqual({ unitPrice: 100, source: 'base' });
  });
  it('uses the highest qualifying quantity break (existing behaviour preserved)', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 10 })).toEqual({ unitPrice: 90, source: 'tier' });
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 49 }).unitPrice).toBe(90);
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 50 }).unitPrice).toBe(80);
    expect(unitPriceFor({ basePrice: 100, tiers: [], qty: 500 }).unitPrice).toBe(100);
  });
  it('an agreed price replaces the normal price', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 1, customerPrice: 95 })).toEqual({ unitPrice: 95, source: 'customer' });
  });
  it('a quantity break still applies when it is lower than the agreed price, never when it is higher', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 10, customerPrice: 95 })).toEqual({ unitPrice: 90, source: 'tier' });
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 10, customerPrice: 85 })).toEqual({ unitPrice: 85, source: 'customer' });
  });
  it('an agreed price above the normal price is honoured (the owner decided it)', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: [], qty: 1, customerPrice: 120 }).unitPrice).toBe(120);
  });
  it('rounds to paise and never produces drift', () => {
    expect(unitPriceFor({ basePrice: 10.005, tiers: [], qty: 1 }).unitPrice).toBe(10.01);
    expect(unitPriceFor({ basePrice: 0.1 + 0.2, tiers: [], qty: 1 }).unitPrice).toBe(0.3);
  });
});

describe('agreed customer prices through the API', () => {
  let T; let admin; let sales; let cust; let other; let product; let outsider;
  beforeAll(async () => {
    T = await createTenant();
    admin = await createUserIn(T.id, { role: 'admin' });
    sales = await createUserIn(T.id, { role: 'sales' });
    cust = await createUserIn(T.id, { role: 'customer' });
    other = await createUserIn(T.id, { role: 'customer' });
    const cat = await Category.create({ slug: `c-${Date.now()}`, nameEn: 'C', nameHi: 'सी', tenantId: T.id });
    const sub = await Subcategory.create({ slug: `s-${Date.now()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: T.id });
    product = await Product.create({ slug: `p-${Date.now()}`, nameEn: 'P', nameHi: 'पी', price: 100, categoryId: cat.id, subcategoryId: sub.id, tenantId: T.id });
    await ProductPriceTier.bulkCreate(TIERS.map((t) => ({ ...t, productId: product.id, tenantId: T.id })));
    const O = await createTenant();
    outsider = await createUserIn(O.id, { role: 'customer' });
  });
  const setPrice = (who, userId, productId, unitPrice) => authed(who.token)(request(app).put(`/api/admin/customer-prices/${userId}/${productId}`)).send({ unitPrice });
  const place = (who, qty) => authed(who.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty }] });

  it('only people who can change prices may set them', async () => {
    expect((await setPrice(sales, cust.id, product.id, 95)).status).toBe(403);
    expect((await setPrice(cust, cust.id, product.id, 1)).status).toBe(403);
    expect((await setPrice(admin, cust.id, product.id, 95)).status).toBe(200);
  });

  it('validates the customer, the product and the amount', async () => {
    for (const bad of [0, -5, 'ten', 1e12, undefined]) expect((await setPrice(admin, cust.id, product.id, bad)).status, String(bad)).toBe(400);
    expect((await setPrice(admin, outsider.id, product.id, 50)).status).toBe(404); // not a customer of this workspace
    expect((await setPrice(admin, admin.id, product.id, 50)).status).toBe(404);    // staff are not customers
    expect((await setPrice(admin, cust.id, 'no-such-product', 50)).status).toBe(404);
  });

  it('charges the agreed price to that customer only, recomputed on the server', async () => {
    await setPrice(admin, cust.id, product.id, 95);
    const mine = (await place(cust, 1)).body;
    const theirs = (await place(other, 1)).body;
    expect((await OrderItem.findOne({ where: { orderId: mine.id } })).price).toBe(95);
    expect((await OrderItem.findOne({ where: { orderId: theirs.id } })).price).toBe(100);
    // a price the client claims is ignored
    const tampered = await authed(cust.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1, price: 1 }] });
    expect((await OrderItem.findOne({ where: { orderId: tampered.body.id } })).price).toBe(95);
  });

  it('a lower quantity break still wins, and a break never raises the price', async () => {
    await setPrice(admin, cust.id, product.id, 95);
    expect((await OrderItem.findOne({ where: { orderId: (await place(cust, 10)).body.id } })).price).toBe(90);
    await setPrice(admin, cust.id, product.id, 85);
    expect((await OrderItem.findOne({ where: { orderId: (await place(cust, 10)).body.id } })).price).toBe(85);
    expect((await OrderItem.findOne({ where: { orderId: (await place(cust, 50)).body.id } })).price).toBe(80);
  });

  it('editing an order reprices with the agreed price', async () => {
    await setPrice(admin, cust.id, product.id, 95);
    const order = (await place(cust, 1)).body;
    const item = (await OrderItem.findOne({ where: { orderId: order.id } }));
    const res = await authed(cust.token)(request(app).put(`/api/orders/${order.id}/edit`)).send({ items: [{ orderItemId: item.id, qty: 2 }] });
    expect(res.status).toBe(200);
    expect((await OrderItem.findByPk(item.id)).price).toBe(95);
    expect((await Order.findByPk(order.id)).total).toBeGreaterThan(0);
  });

  it('removing the agreed price returns the customer to normal pricing; existing orders keep what they paid', async () => {
    await setPrice(admin, cust.id, product.id, 95);
    const before = (await place(cust, 1)).body;
    expect((await setPrice(admin, cust.id, product.id, null)).status).toBe(200);
    const after = (await place(cust, 1)).body;
    expect((await OrderItem.findOne({ where: { orderId: before.id } })).price).toBe(95);
    expect((await OrderItem.findOne({ where: { orderId: after.id } })).price).toBe(100);
  });

  it('lists agreed prices for admins, shows a customer only their own, and audits every change', async () => {
    await setPrice(admin, cust.id, product.id, 92.5);
    const list = await authed(admin.token)(request(app).get(`/api/admin/customer-prices?userId=${cust.id}`));
    expect(list.body.prices.map((p) => p.unitPrice)).toContain(92.5);
    expect((await authed(cust.token)(request(app).get('/api/prices/mine'))).body[product.id]).toBe(92.5);
    expect((await authed(other.token)(request(app).get('/api/prices/mine'))).body[product.id]).toBeUndefined();
    expect((await authed(outsider.token)(request(app).get('/api/prices/mine'))).body).toEqual({});
    expect(await AdminAuditLog.count({ where: { tenantId: T.id, action: 'set_customer_price' } })).toBeGreaterThan(0);
    expect(await CustomerPrice.count({ where: { tenantId: T.id } })).toBeGreaterThan(0);
  });

  it('another workspace cannot read or change these prices', async () => {
    const O = await createTenant();
    const otherAdmin = await createUserIn(O.id, { role: 'admin' });
    expect((await authed(otherAdmin.token)(request(app).get(`/api/admin/customer-prices?userId=${cust.id}`))).body.prices).toEqual([]);
    expect((await setPrice(otherAdmin, cust.id, product.id, 1)).status).toBe(404);
  });
});
