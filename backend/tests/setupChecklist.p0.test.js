import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Product, Subcategory, AppSetting, Tenant } from '../models/index.js';

const get = (u) => authed(u.token)(request(app).get('/api/workspaces/current/checklist'));
const done = (res) => Object.fromEntries(res.body.steps.map((s) => [s.key, s.done]));

describe('workspace first-steps checklist', () => {
  it('starts empty and every step turns done only when the real data exists', async () => {
    const t = await createTenant({ name: 'Fresh Co' });
    const admin = await createUserIn(t.id, { role: 'admin' });
    let res = await get(admin);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(6);
    expect(res.body.completed).toBe(0);

    await AppSetting.create({ tenantId: t.id, key: 'seller', value: { legalName: 'Fresh Co Pvt Ltd' } });
    const cat = await Category.create({ slug: 'c1', nameEn: 'C', nameHi: 'सी', tenantId: t.id });
    const sub = await Subcategory.create({ slug: 's1', nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: t.id });
    const p = await Product.create({ slug: 'p1', nameEn: 'P', nameHi: 'पी', price: 5, brand: 'b', categoryId: cat.id, subcategoryId: sub.id, tenantId: t.id });
    await Tenant.update({ brand: { tagline: 'hi' } }, { where: { id: t.id } });
    await createUserIn(t.id, { role: 'manager' });
    res = await get(admin);
    expect(done(res)).toEqual({ seller: true, category: true, product: true, brand: true, team: true, order: false });

    // a deleted product no longer counts
    await Product.update({ deletedAt: new Date() }, { where: { id: p.id } });
    expect(done(await get(admin)).product).toBe(false);
  });

  it('is private to the workspace and to staff', async () => {
    const A = await createTenant(); const B = await createTenant();
    const adminA = await createUserIn(A.id, { role: 'admin' });
    const custB = await createUserIn(B.id);
    await Category.create({ slug: 'only-b', nameEn: 'B', nameHi: 'बी', tenantId: B.id });
    expect(done(await get(adminA)).category).toBe(false);
    expect((await get(custB)).status).toBe(403);
    expect((await request(app).get('/api/workspaces/current/checklist')).status).toBe(401);
  });
});
