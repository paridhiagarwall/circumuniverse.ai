import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, ProductStock, ProductTax, ProductPriceTier, TenantMembership, AdminAuditLog } from '../models/index.js';

let A; let B; let adminA; let adminB; let custA; let custB; let pA; let pB; let catA; let subA; let catB; let subB;

const mk = async (tenant, tag) => {
  const s = `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cat = await Category.create({ slug: `c-${s}`, nameEn: `Cat ${tag}`, nameHi: 'श्रेणी', tenantId: tenant.id });
  const sub = await Subcategory.create({ slug: `s-${s}`, nameEn: `Sub ${tag}`, nameHi: 'उप', categoryId: cat.id, tenantId: tenant.id });
  const p = await Product.create({ slug: `p-${s}`, nameEn: `Widget ${tag}`, nameHi: 'विजेट', price: 100, brand: tag, categoryId: cat.id, subcategoryId: sub.id, tenantId: tenant.id });
  return { cat, sub, p };
};

beforeAll(async () => {
  A = await createTenant({ name: 'Alpha' }); B = await createTenant({ name: 'Beta' });
  adminA = await createUserIn(A.id, { role: 'admin' }); adminB = await createUserIn(B.id, { role: 'admin' });
  custA = await createUserIn(A.id); custB = await createUserIn(B.id);
  ({ cat: catA, sub: subA, p: pA } = await mk(A, 'Alpha'));
  ({ cat: catB, sub: subB, p: pB } = await mk(B, 'Beta'));
  await ProductStock.create({ productId: pB.id, quantity: 0, lowStockThreshold: 1, tenantId: B.id });
  await Product.update({ inStock: false }, { where: { id: pB.id } });
});

const get = (t, url) => authed(t.token)(request(app).get(url));
const send = (method, t, url, body) => authed(t.token)(request(app)[method](url)).send(body);

describe('tenant isolation: products (read)', () => {
  it('listing, search and fuzzy search never cross workspaces', async () => {
    const a = await get(custA, '/api/products?pageSize=100');
    expect(a.body.products.map((p) => p.id)).toContain(pA.id);
    expect(a.body.products.map((p) => p.id)).not.toContain(pB.id);
    const q = await get(custA, '/api/products?keyword=Widget');
    expect(q.body.products.map((p) => p.id)).not.toContain(pB.id);
    // misspelling forces the trigram fallback, which is raw SQL
    const fuzzy = await get(custA, '/api/products?keyword=Widgit%20Alpa');
    expect(fuzzy.body.products.map((p) => p.id)).not.toContain(pB.id);
    const fuzzyB = await get(custB, '/api/products?keyword=Widgit%20Beeta');
    expect(fuzzyB.body.products.map((p) => p.id)).not.toContain(pA.id);
  });

  it("another workspace's product is 404 by id, with or without a token", async () => {
    expect((await get(custA, `/api/products/${pB.id}`)).status).toBe(404);
    expect((await get(custB, `/api/products/${pA.id}`)).status).toBe(404);
    expect((await get(custA, `/api/products/${pA.id}`)).status).toBe(200);
  });

  it("popular lists and a tenant's price breaks are not exposed across workspaces", async () => {
    const pop = await get(custA, '/api/products/popular-list?limit=50');
    expect((pop.body.products || []).map((p) => p.id)).not.toContain(pB.id);
    expect((await get(custA, `/api/products/${pB.id}/price-tiers`)).status).toBe(404);
  });
});

describe('tenant isolation: products (write)', () => {
  it("A's admin cannot update or delete B's product", async () => {
    expect((await send('put', adminA, `/api/products/${pB.id}`, { price: 1 })).status).toBe(404);
    expect((await send('delete', adminA, `/api/products/${pB.id}`)).status).toBe(404);
    const row = await Product.findByPk(pB.id);
    expect(Number(row.price)).toBe(100);
    expect(row.deletedAt).toBeNull();
  });

  it("a product cannot be created under another workspace's category or subcategory", async () => {
    const base = { nameEn: `X ${Date.now()}`, nameHi: 'एक्स', price: 10 };
    expect((await send('post', adminA, '/api/products', { ...base, categoryId: catB.id, subcategoryId: subB.id })).status).toBe(400);
    expect((await send('post', adminA, '/api/products', { ...base, categoryId: catA.id, subcategoryId: subB.id })).status).toBe(400);
    expect((await send('post', adminA, '/api/products', { ...base, categoryId: catA.id, subcategoryId: subA.id })).status).toBe(201);
  });

  it('a product moved by an update cannot be pointed at another workspace taxonomy', async () => {
    const res = await send('put', adminA, `/api/products/${pA.id}`, { categoryId: catB.id, subcategoryId: subB.id });
    expect(res.status).toBe(400);
  });

  it('created products belong to the creator workspace even if the body names another', async () => {
    const res = await send('post', adminA, '/api/products', { nameEn: `Own ${Date.now()}`, nameHi: 'अपना', price: 10, categoryId: catA.id, subcategoryId: subA.id, tenantId: B.id });
    expect(res.status).toBe(201);
    expect(res.body.tenantId).toBe(A.id);
  });
});

describe('tenant isolation: price breaks, stock, HSN', () => {
  it("A's admin cannot set price breaks, stock or HSN on B's product", async () => {
    expect((await send('put', adminA, `/api/admin/price-tiers/${pB.id}`, { tiers: [{ minQty: 2, unitPrice: 50 }] })).status).toBe(404);
    expect((await send('put', adminA, `/api/admin/stock/${pB.id}`, { quantity: 999 })).status).toBe(404);
    expect((await send('put', adminA, `/api/admin/hsn/${pB.id}`, { hsnCode: '8708' })).status).toBe(404);
    expect(await ProductPriceTier.count({ where: { productId: pB.id } })).toBe(0);
    expect((await ProductStock.findByPk(pB.id)).quantity).toBe(0);
    expect(await ProductTax.count({ where: { productId: pB.id } })).toBe(0);
  });

  it('own stock, price breaks and HSN are stamped with the workspace and listed only there', async () => {
    expect((await send('put', adminA, `/api/admin/stock/${pA.id}`, { quantity: 0, lowStockThreshold: 2 })).status).toBe(200);
    expect((await send('put', adminA, `/api/admin/hsn/${pA.id}`, { hsnCode: '8708' })).status).toBe(200);
    expect((await send('put', adminA, `/api/admin/price-tiers/${pA.id}`, { tiers: [{ minQty: 5, unitPrice: 90 }] })).status).toBe(200);
    expect((await ProductStock.findByPk(pA.id)).tenantId).toBe(A.id);
    expect((await ProductTax.findByPk(pA.id)).tenantId).toBe(A.id);
    expect((await ProductPriceTier.findOne({ where: { productId: pA.id } })).tenantId).toBe(A.id);

    const stockA = await get(adminA, '/api/admin/stock'); const stockB = await get(adminB, '/api/admin/stock');
    expect(Object.keys(stockA.body)).toContain(pA.id); expect(Object.keys(stockA.body)).not.toContain(pB.id);
    expect(Object.keys(stockB.body)).toContain(pB.id); expect(Object.keys(stockB.body)).not.toContain(pA.id);
    const low = await get(adminA, '/api/admin/low-stock');
    expect(low.body.products.map((p) => p.productId)).toContain(pA.id);
    expect(low.body.products.map((p) => p.productId)).not.toContain(pB.id);
    const hsn = await get(adminB, '/api/admin/hsn');
    expect(Object.keys(hsn.body)).not.toContain(pA.id);
    const tiers = await get(adminB, '/api/admin/price-tiers');
    expect(Object.keys(tiers.body)).not.toContain(pA.id);
  });

  it('out-of-stock view shows only the own workspace', async () => {
    const a = await get(adminA, '/api/admin/out-of-stock'); const b = await get(adminB, '/api/admin/out-of-stock');
    expect(a.body.products.map((p) => p.id)).not.toContain(pB.id);
    expect(b.body.products.map((p) => p.id)).toContain(pB.id);
  });
});

describe('tenant isolation: bulk import', () => {
  it('matches categories only inside the importing workspace and stamps imported rows', async () => {
    const rows = [
      { nameEn: `Imp ${Date.now()}`, nameHi: 'आयात', categoryName: catA.nameEn, subcategoryName: subA.nameEn, price: 50 },
      { nameEn: `Imp2 ${Date.now()}`, nameHi: 'आयात', categoryName: catB.nameEn, subcategoryName: subB.nameEn, price: 50 },
    ];
    const res = await send('post', adminA, '/api/products/bulk', { rows });
    expect(res.status).toBe(201);
    expect(res.body.results.map((r) => r.ok)).toEqual([true, false]);
    const imported = await Product.findOne({ where: { nameEn: rows[0].nameEn } });
    expect(imported.tenantId).toBe(A.id);
  });
});

describe('tenant isolation: admin directory and audit log', () => {
  it('user and customer search list only members of the admin workspace', async () => {
    const a = await get(adminA, `/api/admin/users?search=Tenant`);
    const ids = a.body.users.map((u) => u.id);
    expect(ids).toContain(custA.id);
    expect(ids).not.toContain(custB.id);
    const c = await get(adminA, '/api/admin/customers?search=Tenant');
    expect(c.body.customers.map((u) => u.id)).not.toContain(custB.id);
  });

  it("a customer of another workspace is 404 in detail and cannot have their role changed", async () => {
    expect((await get(adminA, `/api/admin/customers/${custB.id}`)).status).toBe(404);
    expect((await send('put', adminA, `/api/admin/users/${custB.id}/role`, { role: 'admin' })).status).toBe(404);
    expect((await TenantMembership.findOne({ where: { userId: custB.id } })).role).toBe('customer');
  });

  it('audit log and dashboard summary are per workspace', async () => {
    await send('put', adminA, `/api/products/${pA.id}`, { price: 101 });
    await send('delete', adminB, `/api/products/${pB.id}`);
    const a = await get(adminA, '/api/admin/audit-log'); const b = await get(adminB, '/api/admin/audit-log');
    expect(a.body.entries.every((e) => e.tenantId === A.id)).toBe(true);
    expect(b.body.entries.every((e) => e.tenantId === B.id)).toBe(true);
    expect(b.body.entries.some((e) => e.action === 'delete_product')).toBe(true);
    expect(a.body.entries.some((e) => e.action === 'delete_product' && e.targetId === pB.id)).toBe(false);
    expect((await get(adminA, '/api/admin/dashboard-summary')).status).toBe(200);
    expect(await AdminAuditLog.count({ where: { tenantId: B.id, action: 'delete_product' } })).toBe(1);
  });
});
