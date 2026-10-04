import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory } from '../models/index.js';

// Two workspaces, each with an admin and a category. Every route is exercised
// with A's token against B's ids; the answer must always be "not found" or an
// empty list, never B's data and never a write that touches B.
let A; let B; let adminA; let adminB; let customerA; let catA; let catB;

beforeAll(async () => {
  A = await createTenant({ name: 'Alpha Traders' });
  B = await createTenant({ name: 'Beta Wholesale' });
  adminA = await createUserIn(A.id, { role: 'admin' });
  adminB = await createUserIn(B.id, { role: 'admin' });
  customerA = await createUserIn(A.id, { role: 'customer' });
  const s = Date.now();
  catA = await Category.create({ slug: `alpha-${s}`, nameEn: 'Alpha Cat', nameHi: 'अल्फा', tenantId: A.id });
  catB = await Category.create({ slug: `beta-${s}`, nameEn: 'Beta Cat', nameHi: 'बीटा', tenantId: B.id });
  await Subcategory.create({ slug: `alpha-sub-${s}`, nameEn: 'Alpha Sub', nameHi: 'अल्फा उप', categoryId: catA.id, tenantId: A.id });
});

const names = (res) => res.body.map((c) => c.nameEn);

describe('tenant isolation: categories', () => {
  it('each workspace lists only its own categories', async () => {
    const a = await authed(adminA.token)(request(app).get('/api/categories'));
    const b = await authed(adminB.token)(request(app).get('/api/categories'));
    expect(names(a)).toContain('Alpha Cat');
    expect(names(a)).not.toContain('Beta Cat');
    expect(names(b)).toContain('Beta Cat');
    expect(names(b)).not.toContain('Alpha Cat');
  });

  it("a customer of A cannot read B's category by id", async () => {
    const res = await authed(customerA.token)(request(app).get(`/api/categories/${catB.id}`));
    expect(res.status).toBe(404);
  });

  it('A can read its own category by id with its subcategories', async () => {
    const res = await authed(adminA.token)(request(app).get(`/api/categories/${catA.id}`));
    expect(res.status).toBe(200);
    expect(res.body.subcategories.map((s) => s.nameEn)).toEqual(['Alpha Sub']);
  });

  it("A's admin cannot update B's category", async () => {
    const res = await authed(adminA.token)(request(app).put(`/api/categories/${catB.id}`)).send({ nameEn: 'Hacked' });
    expect(res.status).toBe(404);
    expect((await Category.findByPk(catB.id)).nameEn).toBe('Beta Cat');
  });

  it("A's admin cannot delete B's category", async () => {
    const res = await authed(adminA.token)(request(app).delete(`/api/categories/${catB.id}`));
    expect(res.status).toBe(404);
    expect(await Category.findByPk(catB.id)).not.toBeNull();
  });

  it("A's admin cannot add a subcategory under B's category", async () => {
    const res = await authed(adminA.token)(request(app).post(`/api/categories/${catB.id}/subcategories`)).send({ nameEn: 'Intruder', nameHi: 'घुसपैठिया' });
    expect(res.status).toBe(404);
    expect(await Subcategory.count({ where: { categoryId: catB.id } })).toBe(0);
  });

  it('a category created by A belongs to A and is invisible to B', async () => {
    const created = await authed(adminA.token)(request(app).post('/api/categories')).send({ nameEn: `Fresh ${Date.now()}`, nameHi: 'ताज़ा' });
    expect(created.status).toBe(201);
    expect(created.body.tenantId).toBe(A.id);
    const b = await authed(adminB.token)(request(app).get('/api/categories'));
    expect(names(b)).not.toContain(created.body.nameEn);
  });

  it('a body-supplied tenantId is ignored on create', async () => {
    const created = await authed(adminA.token)(request(app).post('/api/categories')).send({ nameEn: `Spoof ${Date.now()}`, nameHi: 'नकली', tenantId: B.id });
    expect(created.status).toBe(201);
    expect(created.body.tenantId).toBe(A.id);
  });

  it('a customer cannot use admin routes in their own workspace', async () => {
    const res = await authed(customerA.token)(request(app).post('/api/categories')).send({ nameEn: 'Nope', nameHi: 'नहीं' });
    expect(res.status).toBe(403);
  });

  it('guests see the default workspace only, never another tenant', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(names(res)).not.toContain('Alpha Cat');
    expect(names(res)).not.toContain('Beta Cat');
  });
});
