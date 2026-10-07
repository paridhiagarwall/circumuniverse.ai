import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, ProductPriceTier, OrderItem, CustomerGroup, CustomerProfile } from '../models/index.js';
import { unitPriceFor } from '../utils/pricing.js';

const TIERS = [{ minQty: 10, unitPrice: 85 }];

describe('group discount in the price rules', () => {
  it('takes the percentage off the normal price', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: [], qty: 1, groupDiscountPercent: 10 })).toEqual({ unitPrice: 90, source: 'group' });
  });
  it('a quantity break applies only when lower than the group price', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: TIERS, qty: 10, groupDiscountPercent: 10 })).toEqual({ unitPrice: 85, source: 'tier' });
    expect(unitPriceFor({ basePrice: 100, tiers: [{ minQty: 10, unitPrice: 95 }], qty: 10, groupDiscountPercent: 10 }).unitPrice).toBe(90);
  });
  it('an agreed customer price beats the group discount', () => {
    expect(unitPriceFor({ basePrice: 100, tiers: [], qty: 1, customerPrice: 97, groupDiscountPercent: 10 })).toEqual({ unitPrice: 97, source: 'customer' });
  });
  it('ignores a discount that is not a sane number', () => {
    for (const bad of [NaN, -5, undefined]) expect(unitPriceFor({ basePrice: 100, tiers: [], qty: 1, groupDiscountPercent: bad }).unitPrice).toBe(100);
    expect(unitPriceFor({ basePrice: 100, tiers: [], qty: 1, groupDiscountPercent: 99 }).unitPrice).toBe(50); // capped at 50%
  });
});

describe('customer groups (API and orders)', () => {
  let T; let admin; let sales; let finance; let cust; let other; let product; let outsider; let outsiderAdmin;
  beforeAll(async () => {
    T = await createTenant();
    admin = await createUserIn(T.id, { role: 'admin' });
    sales = await createUserIn(T.id, { role: 'sales' });
    finance = await createUserIn(T.id, { role: 'viewer' });
    cust = await createUserIn(T.id, { role: 'customer' });
    other = await createUserIn(T.id, { role: 'customer' });
    const cat = await Category.create({ slug: `c-${Date.now()}`, nameEn: 'C', nameHi: 'सी', tenantId: T.id });
    const sub = await Subcategory.create({ slug: `s-${Date.now()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: T.id });
    product = await Product.create({ slug: `p-${Date.now()}`, nameEn: 'P', nameHi: 'पी', price: 100, categoryId: cat.id, subcategoryId: sub.id, tenantId: T.id });
    await ProductPriceTier.bulkCreate(TIERS.map((t) => ({ ...t, productId: product.id, tenantId: T.id })));
    const O = await createTenant();
    outsider = await createUserIn(O.id, { role: 'customer' });
    outsiderAdmin = await createUserIn(O.id, { role: 'admin' });
  });
  const api = (m, who, url, body) => authed(who.token)(request(app)[m](url)).send(body);
  const place = (who, qty) => api('post', who, '/api/orders', { orderType: 'now', items: [{ type: 'product', productId: product.id, qty }] });

  it('managers create groups; viewers can read but not change; customers get nothing', async () => {
    const created = await api('post', admin, '/api/admin/customer-groups', { name: 'Wholesale', discountPercent: 10 });
    expect(created.status).toBe(201);
    expect((await api('post', finance, '/api/admin/customer-groups', { name: 'X1', discountPercent: 5 })).status).toBe(403);
    expect((await api('get', finance, '/api/admin/customer-groups')).status).toBe(200);
    expect((await api('get', cust, '/api/admin/customer-groups')).status).toBe(403);
    expect((await api('post', admin, '/api/admin/customer-groups', { name: 'Wholesale', discountPercent: 5 })).status).toBe(409);
  });

  it('validates name and percentage', async () => {
    for (const body of [{ name: 'A', discountPercent: 5 }, { name: 'Good name', discountPercent: 51 }, { name: 'Good name', discountPercent: -1 }, { name: 'Good name', discountPercent: 'ten' }]) {
      expect((await api('post', admin, '/api/admin/customer-groups', body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it('charges the group price to members only, ignores a client price, and stops when removed', async () => {
    const g = (await api('post', admin, '/api/admin/customer-groups', { name: 'Dealers', discountPercent: 20 })).body;
    expect((await api('put', admin, `/api/admin/customers/${cust.id}/profile`, { groupId: g.id })).status).toBe(200);
    const mine = (await api('post', cust, '/api/orders', { orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1, price: 1 }] })).body;
    expect((await OrderItem.findOne({ where: { orderId: mine.id } })).price).toBe(80);
    const theirs = (await place(other, 1)).body;
    expect((await OrderItem.findOne({ where: { orderId: theirs.id } })).price).toBe(100);
    // a quantity break lower than the group price still wins
    const bulk = (await place(cust, 10)).body;
    expect((await OrderItem.findOne({ where: { orderId: bulk.id } })).price).toBe(80);

    expect((await api('put', admin, `/api/admin/customers/${cust.id}/profile`, { groupId: null })).status).toBe(200);
    const after = (await place(cust, 1)).body;
    expect((await OrderItem.findOne({ where: { orderId: after.id } })).price).toBe(100);
  });

  it('deleting a group removes the discount from its members', async () => {
    const g = (await api('post', admin, '/api/admin/customer-groups', { name: 'Temp', discountPercent: 30 })).body;
    await api('put', admin, `/api/admin/customers/${other.id}/profile`, { groupId: g.id });
    expect((await api('delete', admin, `/api/admin/customer-groups/${g.id}`)).status).toBe(200);
    expect((await CustomerProfile.findByPk(other.id)).groupId).toBeNull();
    const o = (await place(other, 1)).body;
    expect((await OrderItem.findOne({ where: { orderId: o.id } })).price).toBe(100);
  });

  it('stays inside the workspace', async () => {
    const g = (await api('post', admin, '/api/admin/customer-groups', { name: 'Private', discountPercent: 15 })).body;
    // another workspace cannot see, edit or delete it, nor assign it to its customers
    expect((await api('get', outsiderAdmin, '/api/admin/customer-groups')).body.groups.map((x) => x.id)).not.toContain(g.id);
    expect((await api('put', outsiderAdmin, `/api/admin/customer-groups/${g.id}`, { discountPercent: 1 })).status).toBe(404);
    expect((await api('delete', outsiderAdmin, `/api/admin/customer-groups/${g.id}`)).status).toBe(404);
    expect((await api('put', outsiderAdmin, `/api/admin/customers/${outsider.id}/profile`, { groupId: g.id })).status).toBe(400);
    expect((await CustomerGroup.findByPk(g.id)).discountPercent).toBe(15);
    // sales have customer.manage in the role table, so they may create groups in their own workspace
    expect((await api('post', sales, '/api/admin/customer-groups', { name: 'Sales made', discountPercent: 5 })).status).toBe(201);
  });
});
