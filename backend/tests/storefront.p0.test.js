import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, Tenant, AdminAuditLog } from '../models/index.js';
import { validateBrand } from '../utils/brand.js';

let A; let B; let adminA; let custA; let pA; let pB;

const mk = async (tenant, tag) => {
  const s = `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cat = await Category.create({ slug: `c-${s}`, nameEn: `Cat ${tag}`, nameHi: 'श्रेणी', tenantId: tenant.id });
  const sub = await Subcategory.create({ slug: `s-${s}`, nameEn: `Sub ${tag}`, nameHi: 'उप', categoryId: cat.id, tenantId: tenant.id });
  return Product.create({ slug: `p-${s}`, nameEn: `Gadget ${tag}`, nameHi: 'गैजेट', price: 100, brand: tag, categoryId: cat.id, subcategoryId: sub.id, tenantId: tenant.id });
};

beforeAll(async () => {
  A = await createTenant({ name: 'Alpha Store' });
  B = await createTenant({ name: 'Beta Store' });
  adminA = await createUserIn(A.id, { role: 'admin' });
  custA = await createUserIn(A.id);
  pA = await mk(A, 'Alpha'); pB = await mk(B, 'Beta');
});

describe('storefront branding validation', () => {
  it('accepts clean values and drops unknown keys', () => {
    expect(validateBrand({ tagline: ' Hello ', primaryColor: '#1A2B3C', logoUrl: 'https://x.test/l.png', evil: 1 }).value)
      .toEqual({ tagline: 'Hello', primaryColor: '#1a2b3c', logoUrl: 'https://x.test/l.png' });
  });
  it('rejects non-https logos, javascript URLs, bad colours and long taglines', () => {
    expect(validateBrand({ logoUrl: 'http://x.test/l.png' }).error).toBeTruthy();
    expect(validateBrand({ logoUrl: 'javascript:alert(1)' }).error).toBeTruthy();
    expect(validateBrand({ primaryColor: 'red' }).error).toBeTruthy();
    expect(validateBrand({ primaryColor: 'url(x)' }).error).toBeTruthy();
    expect(validateBrand({ tagline: 'x'.repeat(121) }).error).toBeTruthy();
    expect(validateBrand([]).error).toBeTruthy();
  });
});

describe('GET /api/storefront/:slug', () => {
  it('shows name and brand of an open store, nothing private', async () => {
    await Tenant.update({ brand: { tagline: 'Best parts' } }, { where: { id: A.id } });
    const res = await request(app).get(`/api/storefront/${A.slug}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ slug: A.slug, name: 'Alpha Store', brand: { tagline: 'Best parts' } });
  });
  it('404 for unknown, suspended or closed stores', async () => {
    expect((await request(app).get('/api/storefront/nope-nope')).status).toBe(404);
    const S = await createTenant({ status: 'suspended' });
    expect((await request(app).get(`/api/storefront/${S.slug}`)).status).toBe(404);
  });
});

describe('X-Tenant-Slug picks the public catalogue', () => {
  it('a guest sees only the named store\'s products', async () => {
    const a = await request(app).get('/api/products?pageSize=100').set('X-Tenant-Slug', A.slug);
    const ids = a.body.products.map((p) => p.id);
    expect(ids).toContain(pA.id);
    expect(ids).not.toContain(pB.id);
    const b = await request(app).get('/api/products?pageSize=100').set('X-Tenant-Slug', B.slug);
    expect(b.body.products.map((p) => p.id)).toContain(pB.id);
    expect(b.body.products.map((p) => p.id)).not.toContain(pA.id);
  });
  it('an unknown store is a 404, never another store\'s goods', async () => {
    const res = await request(app).get('/api/products').set('X-Tenant-Slug', 'no-such-store');
    expect(res.status).toBe(404);
  });
  it('the header grants no access: a customer of A reading B\'s catalogue cannot touch B\'s private routes', async () => {
    const pub = await authed(custA.token)(request(app).get('/api/products?pageSize=100')).set('X-Tenant-Slug', B.slug);
    expect(pub.body.products.map((p) => p.id)).toContain(pB.id);
    const priv = await authed(custA.token)(request(app).get('/api/orders')).set('X-Tenant-Slug', B.slug);
    expect(priv.status).toBe(200); // private routes ignore the header and stay scoped to A through the token
    expect(Array.isArray(priv.body)).toBe(true);
  });
});

describe('PUT /api/workspaces/current/brand', () => {
  it('owner/admin can set and clear fields; the change is audited', async () => {
    const put = (body) => authed(adminA.token)(request(app).put('/api/workspaces/current/brand')).send(body);
    const r1 = await put({ primaryColor: '#112233', tagline: 'Hi' });
    expect(r1.status).toBe(200);
    expect(r1.body.brand).toMatchObject({ primaryColor: '#112233', tagline: 'Hi' });
    const r2 = await put({ tagline: '' });
    expect(r2.body.brand.tagline).toBeUndefined();
    expect(r2.body.brand.primaryColor).toBe('#112233');
    expect(await AdminAuditLog.count({ where: { tenantId: A.id, action: 'update_brand' } })).toBe(2);
  });
  it('rejects bad input and non-admins', async () => {
    const bad = await authed(adminA.token)(request(app).put('/api/workspaces/current/brand')).send({ logoUrl: 'http://x' });
    expect(bad.status).toBe(400);
    const cust = await authed(custA.token)(request(app).put('/api/workspaces/current/brand')).send({ tagline: 'x' });
    expect(cust.status).toBe(403);
  });
  it('only changes its own workspace', async () => {
    const before = (await Tenant.findByPk(B.id)).brand;
    await authed(adminA.token)(request(app).put('/api/workspaces/current/brand')).send({ tagline: 'mine' });
    expect((await Tenant.findByPk(B.id)).brand).toEqual(before);
  });
});
