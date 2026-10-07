import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, AppSetting, InvoiceCounter, sequelize } from '../models/index.js';
import { getSetting } from '../utils/settings.js';
import { nextDocumentNumber } from '../controllers/invoiceController.js';

let A; let B; let adminA; let adminB;
beforeAll(async () => {
  A = await createTenant();
  B = await createTenant();
  adminA = await createUserIn(A.id, { role: 'admin' });
  adminB = await createUserIn(B.id, { role: 'admin' });
});

const slug = () => `shared-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

describe('per-tenant uniqueness: slugs', () => {
  it('two tenants can use the same category, subcategory and product slug', async () => {
    const s = slug();
    const catA = await Category.create({ slug: s, nameEn: 'X', nameHi: 'एक्स', tenantId: A.id });
    const catB = await Category.create({ slug: s, nameEn: 'X', nameHi: 'एक्स', tenantId: B.id });
    const subA = await Subcategory.create({ slug: s, nameEn: 'S', nameHi: 'एस', categoryId: catA.id, tenantId: A.id });
    await Subcategory.create({ slug: s, nameEn: 'S', nameHi: 'एस', categoryId: catB.id, tenantId: B.id });
    await Product.create({ slug: s, nameEn: 'P', nameHi: 'पी', price: 10, categoryId: catA.id, subcategoryId: subA.id, tenantId: A.id });
    const subB = await Subcategory.findOne({ where: { categoryId: catB.id } });
    await Product.create({ slug: s, nameEn: 'P', nameHi: 'पी', price: 10, categoryId: catB.id, subcategoryId: subB.id, tenantId: B.id });
    expect(await Category.count({ where: { slug: s } })).toBe(2);
  });

  it('the same tenant still cannot reuse a slug', async () => {
    const s = slug();
    await Category.create({ slug: s, nameEn: 'X', nameHi: 'एक्स', tenantId: A.id });
    await expect(Category.create({ slug: s, nameEn: 'Y', nameHi: 'वाई', tenantId: A.id })).rejects.toThrow();
  });

  it('creating a same-named category in two workspaces through the API works for both', async () => {
    const name = `Twin ${Date.now()}`;
    const a = await authed(adminA.token)(request(app).post('/api/categories')).send({ nameEn: name, nameHi: 'जुड़वां' });
    const b = await authed(adminB.token)(request(app).post('/api/categories')).send({ nameEn: name, nameHi: 'जुड़वां' });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body.slug).toBe(b.body.slug);
  });
});

describe('per-tenant settings', () => {
  it('each tenant has its own value and defaults do not leak between them', async () => {
    const put = await authed(adminA.token)(request(app).put('/api/admin/settings/leadTime')).send({ text: 'Alpha ships in 3 days' });
    expect(put.status).toBe(200);
    expect((await getSetting('leadTime', A.id)).text).toBe('Alpha ships in 3 days');
    expect((await getSetting('leadTime', B.id)).text).toBe('');
  });

  it("an admin's settings screen shows only their own workspace", async () => {
    await authed(adminB.token)(request(app).put('/api/admin/settings/leadTime')).send({ text: 'Beta same day' });
    const a = await authed(adminA.token)(request(app).get('/api/admin/settings'));
    const b = await authed(adminB.token)(request(app).get('/api/admin/settings'));
    expect(a.body.values.leadTime.text).toBe('Alpha ships in 3 days');
    expect(b.body.values.leadTime.text).toBe('Beta same day');
    expect(await AppSetting.count({ where: { key: 'leadTime', tenantId: [A.id, B.id] } })).toBe(2);
  });

  it('public settings show the visiting customer their own workspace', async () => {
    const cust = await createUserIn(A.id, { role: 'customer' });
    const res = await authed(cust.token)(request(app).get('/api/settings/public'));
    expect(res.body.leadTime.text).toBe('Alpha ships in 3 days');
  });
});

describe('per-tenant invoice numbering', () => {
  it('each tenant runs its own gap-free sequence from 1', async () => {
    const t1 = await createTenant();
    const t2 = await createTenant();
    const numbers = async (tenantId, n) => {
      const out = [];
      for (let i = 0; i < n; i += 1) out.push(await sequelize.transaction((tx) => nextDocumentNumber('INV', 'ZZ', tx, new Date('2026-10-05T10:00:00+05:30'), tenantId)));
      return out;
    };
    expect(await numbers(t1.id, 3)).toEqual(['ZZ/2026-27/0001', 'ZZ/2026-27/0002', 'ZZ/2026-27/0003']);
    expect(await numbers(t2.id, 2)).toEqual(['ZZ/2026-27/0001', 'ZZ/2026-27/0002']);
    expect(await InvoiceCounter.count({ where: { tenantId: [t1.id, t2.id] } })).toBe(2);
  });

  it('concurrent allocation within one tenant never repeats or skips', async () => {
    const t = await createTenant();
    const results = await Promise.all(Array.from({ length: 12 }, () =>
      sequelize.transaction((tx) => nextDocumentNumber('CN', 'CN', tx, new Date('2026-10-05T10:00:00+05:30'), t.id))));
    const seqs = results.map((r) => Number(r.split('/').pop())).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });
});
