import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, STRONG_PASSWORD, getLastOtp, authed, createTenant, createUserIn } from './helpers.js';
import { Tenant, TenantMembership, Subscription, Plan, Category, Subcategory, AppSetting, BillingEvent, Product, User } from '../models/index.js';
import { getEntitlements, currentUsage, assertWithinPlan, recordUsage, PlanLimitError, GRACE_DAYS } from '../utils/entitlements.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';

let n = 0;
const uniq = () => `${Date.now()}${process.hrtime.bigint()}${n++}`;

// A business account the way a visitor to the marketing site signs up: register
// as a business, verify the email, then create a workspace.
const signUpBusiness = async ({ verify = true } = {}) => {
  const id = uniq();
  const email = `biz_${id}@example.com`;
  const reg = await request(app).post('/api/auth/register').send({
    name: `Owner ${id}`, email, phone: `7${id.slice(-9).padStart(9, '0')}`, password: STRONG_PASSWORD, accountType: 'business',
  });
  expect(reg.status).toBe(201);
  if (verify) {
    const v = await authed(reg.body.token)(request(app).post('/api/auth/verify')).send({ otp: getLastOtp(email) });
    expect(v.status).toBe(200);
  }
  return { token: reg.body.token, id: reg.body.id, email };
};
const createWorkspace = (owner, body) => authed(owner.token)(request(app).post('/api/workspaces')).send(body);

describe('business signup', () => {
  it('a business account belongs to no workspace until it creates one', async () => {
    const owner = await signUpBusiness({ verify: false });
    expect(await TenantMembership.count({ where: { userId: owner.id } })).toBe(0);
    const me = await authed(owner.token)(request(app).get('/api/auth/me'));
    expect(me.status).toBe(200);
    expect(me.body.workspace).toBeNull();
    // and cannot touch workspace data until then
    expect((await authed(owner.token)(request(app).get('/api/cart'))).status).toBe(403);
  });

  it('refuses to create a workspace before the email is verified', async () => {
    const owner = await signUpBusiness({ verify: false });
    const res = await createWorkspace(owner, { name: 'Early Bird Traders' });
    expect(res.status).toBe(403);
    expect(await Tenant.count({ where: { name: 'Early Bird Traders' } })).toBe(0);
  });
});

describe('creating a workspace', () => {
  it('creates tenant, owner membership, trial subscription, settings and a template catalogue', async () => {
    const owner = await signUpBusiness();
    const res = await createWorkspace(owner, {
      name: 'Gupta Auto Spares', industryTemplate: 'automotive', country: 'IN', gstin: '09ABCDE1234F1Z5', address: 'Plot 12, Sector 62, Noida',
    });
    expect(res.status).toBe(201);
    const tenant = await Tenant.findByPk(res.body.workspace.id);
    expect(tenant.status).toBe('trial');
    expect(tenant.industryTemplate).toBe('automotive');
    expect(tenant.slug).toMatch(/^gupta-auto-spares/);
    expect((await TenantMembership.findOne({ where: { userId: owner.id, tenantId: tenant.id } })).role).toBe('owner');

    const sub = await Subscription.findOne({ where: { tenantId: tenant.id } });
    expect(sub.planKey).toBe('trial');
    expect(sub.status).toBe('trial');
    expect(new Date(sub.trialEndsAt).getTime()).toBeGreaterThan(Date.now() + 13 * 86400000);
    expect(await BillingEvent.count({ where: { tenantId: tenant.id, type: 'trial_started' } })).toBe(1);

    const seller = (await AppSetting.findOne({ where: { tenantId: tenant.id, key: 'seller' } })).value;
    expect(seller).toMatchObject({ legalName: 'Gupta Auto Spares', gstin: '09ABCDE1234F1Z5', stateCode: '09' });

    const cats = await Category.findAll({ where: { tenantId: tenant.id } });
    expect(cats.map((c) => c.nameEn).sort()).toEqual(['Auto Parts', 'Automotive Lubricants']);
    expect(await Subcategory.count({ where: { tenantId: tenant.id } })).toBe(9);
    expect(cats.every((c) => /[ऀ-ॿ]/.test(c.nameHi))).toBe(true);
  });

  it('returns a token that works in the new workspace at once', async () => {
    const owner = await signUpBusiness();
    const ws = (await createWorkspace(owner, { name: 'Fresh Start Traders' })).body;
    const me = await authed(ws.token)(request(app).get('/api/auth/me'));
    expect(me.body.workspace).toMatchObject({ id: ws.workspace.id, role: 'owner' });
    expect(me.body.role).toBe('admin');
    // the owner can use back-office routes of their own workspace
    expect((await authed(ws.token)(request(app).get('/api/admin/dashboard-summary'))).status).toBe(200);
    const cur = await authed(ws.token)(request(app).get('/api/workspaces/current'));
    expect(cur.body.subscription).toMatchObject({ planKey: 'trial', state: 'trial' });
    expect(cur.body.usage.products).toBe(0);
  });

  it('a new workspace starts empty and cannot see the original business or another tenant', async () => {
    const owner = await signUpBusiness();
    const ws = (await createWorkspace(owner, { name: 'Isolated Wholesale', industryTemplate: 'general' })).body;
    const products = await authed(ws.token)(request(app).get('/api/products?pageSize=100'));
    expect(products.body.products).toEqual([]);
    const cats = await authed(ws.token)(request(app).get('/api/categories'));
    expect(cats.body).toEqual([]);
    expect(await Category.count({ where: { tenantId: ws.workspace.id } })).toBe(0);
    // the default workspace data is untouched and unaffected
    expect(await Tenant.findByPk(DEFAULT_TENANT_ID)).not.toBeNull();
  });

  it('two businesses with the same name get distinct slugs', async () => {
    const a = (await createWorkspace(await signUpBusiness(), { name: 'Twin Traders' })).body.workspace;
    const b = (await createWorkspace(await signUpBusiness(), { name: 'Twin Traders' })).body.workspace;
    expect(a.slug).not.toBe(b.slug);
  });

  it('validates input', async () => {
    const owner = await signUpBusiness();
    for (const body of [
      {}, { name: 'x' }, { name: 'Ok Name', industryTemplate: 'spaceships' }, { name: 'Ok Name', country: 'India' },
      { name: 'Ok Name', currency: 'rupee' }, { name: 'Ok Name', timezone: 'Mars/Base' }, { name: 'Ok Name', gstin: 'BAD' },
    ]) {
      const res = await createWorkspace(owner, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await TenantMembership.count({ where: { userId: owner.id } })).toBe(0);
  });

  it('caps how many workspaces one person can own', async () => {
    const owner = await signUpBusiness();
    for (let i = 0; i < 3; i += 1) expect((await createWorkspace(owner, { name: `Branch ${i} Traders` })).status).toBe(201);
    expect((await createWorkspace(owner, { name: 'Branch 4 Traders' })).status).toBe(400);
  });

  it('requires a signed-in user', async () => {
    expect((await request(app).post('/api/workspaces').send({ name: 'No Token Co' })).status).toBe(401);
  });

  it('lists templates publicly', async () => {
    const res = await request(app).get('/api/workspaces/templates');
    expect(res.body.map((t) => t.key).sort()).toEqual(['automotive', 'general']);
  });
});

describe('workspaces: listing and switching', () => {
  it('lists the caller workspaces and switches only to one they belong to', async () => {
    const owner = await signUpBusiness();
    const a = (await createWorkspace(owner, { name: 'First Shop' })).body;
    const b = (await createWorkspace(owner, { name: 'Second Shop' })).body;
    const list = await authed(a.token)(request(app).get('/api/workspaces'));
    expect(list.body.workspaces.map((w) => w.id).sort()).toEqual([a.workspace.id, b.workspace.id].sort());
    expect(list.body.activeWorkspaceId).toBe(a.workspace.id);
    const sw = await authed(a.token)(request(app).post('/api/workspaces/switch')).send({ tenantId: b.workspace.id });
    expect(sw.status).toBe(200);
    const me = await authed(sw.body.token)(request(app).get('/api/auth/me'));
    expect(me.body.workspace.id).toBe(b.workspace.id);
  });

  it("refuses to switch into someone else's workspace, and ignores a forged claim", async () => {
    const mine = await createWorkspace(await signUpBusiness(), { name: 'Mine Traders' });
    const theirs = await createWorkspace(await signUpBusiness(), { name: 'Theirs Traders' });
    const res = await authed(mine.body.token)(request(app).post('/api/workspaces/switch')).send({ tenantId: theirs.body.workspace.id });
    expect(res.status).toBe(403);
    const none = await authed(mine.body.token)(request(app).post('/api/workspaces/switch')).send({});
    expect(none.status).toBe(400);
  });
});

describe('customer signup into a workspace', () => {
  it('joins the named workspace as a customer and sees only its catalogue', async () => {
    const owner = await signUpBusiness();
    const ws = (await createWorkspace(owner, { name: 'Storefront Co', industryTemplate: 'automotive' })).body;
    const id = uniq();
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Buyer', email: `buyer_${id}@example.com`, phone: `6${id.slice(-9).padStart(9, '0')}`, password: STRONG_PASSWORD, tenantSlug: ws.workspace.slug,
    });
    expect(reg.status).toBe(201);
    const m = await TenantMembership.findOne({ where: { userId: reg.body.id } });
    expect(m.tenantId).toBe(ws.workspace.id);
    expect(m.role).toBe('customer');
    const cats = await authed(reg.body.token)(request(app).get('/api/categories'));
    expect(cats.body.length).toBe(2);
  });

  it('refuses an unknown or suspended workspace', async () => {
    const id = uniq();
    const body = { name: 'Buyer', email: `b_${id}@example.com`, phone: `6${id.slice(-9).padStart(9, '0')}`, password: STRONG_PASSWORD };
    expect((await request(app).post('/api/auth/register').send({ ...body, tenantSlug: 'no-such-shop' })).status).toBe(404);
    const t = await createTenant({ status: 'suspended' });
    const id2 = uniq();
    const res = await request(app).post('/api/auth/register').send({ ...body, email: `c_${id2}@example.com`, phone: `6${id2.slice(-9).padStart(9, '0')}`, tenantSlug: t.slug });
    expect(res.status).toBe(404);
    expect(await User.count({ where: { email: `c_${id2}@example.com` } })).toBe(0);
  });
});

describe('entitlements', () => {
  const tenantOn = async (planKey, overrides = {}) => {
    const t = await createTenant({ plan: planKey });
    if (overrides.subscription) await Subscription.update(overrides.subscription, { where: { tenantId: t.id } });
    return t;
  };
  const withLimits = async (limits) => {
    const key = `test-${uniq()}`;
    await Plan.create({ key, name: key, limits, trialDays: 0 });
    return key;
  };

  it('Tenant 1 runs on the unlimited internal plan', async () => {
    const ent = await getEntitlements(DEFAULT_TENANT_ID);
    expect(ent.plan.key).toBe('internal');
    expect(ent.state).toBe('active');
    await expect(assertWithinPlan(DEFAULT_TENANT_ID, 'product', { adding: 1000000 })).resolves.toBeTruthy();
  });

  it('a tenant with no subscription is restricted (fails closed)', async () => {
    const t = await Tenant.create({ slug: `nosub-${uniq()}`, name: 'No Sub' });
    expect((await getEntitlements(t.id)).state).toBe('restricted');
    await expect(assertWithinPlan(t.id, 'product')).rejects.toBeInstanceOf(PlanLimitError);
  });

  it('enforces the product limit through the API and reports a machine-readable code', async () => {
    const plan = await withLimits({ maxProducts: 1, maxUsers: null, bulkImport: true });
    const t = await tenantOn(plan);
    const admin = await createUserIn(t.id, { role: 'admin' });
    const cat = await Category.create({ slug: `c-${uniq()}`, nameEn: 'C', nameHi: 'सी', tenantId: t.id });
    const sub = await Subcategory.create({ slug: `s-${uniq()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: t.id });
    const body = { nameEn: `P ${uniq()}`, nameHi: 'पी', price: 10, categoryId: cat.id, subcategoryId: sub.id };
    expect((await authed(admin.token)(request(app).post('/api/products')).send(body)).status).toBe(201);
    const second = await authed(admin.token)(request(app).post('/api/products')).send({ ...body, nameEn: `P2 ${uniq()}` });
    expect(second.status).toBe(403);
    expect(second.body).toMatchObject({ code: 'PLAN_LIMIT', limit: 'maxProducts' });
    expect(await Product.count({ where: { tenantId: t.id } })).toBe(1);
  });

  it('blocks a bulk import that would exceed the limit, and one when bulk import is not in the plan', async () => {
    const tight = await tenantOn(await withLimits({ maxProducts: 1, bulkImport: true }));
    const noBulk = await tenantOn(await withLimits({ maxProducts: 100, bulkImport: false }));
    for (const [t, code] of [[tight, 'maxProducts'], [noBulk, 'bulkImport']]) {
      const admin = await createUserIn(t.id, { role: 'admin' });
      const cat = await Category.create({ slug: `c-${uniq()}`, nameEn: 'Cat', nameHi: 'कैट', tenantId: t.id });
      await Subcategory.create({ slug: `s-${uniq()}`, nameEn: 'Sub', nameHi: 'सब', categoryId: cat.id, tenantId: t.id });
      const rows = [1, 2].map((i) => ({ nameEn: `Imp ${uniq()}`, nameHi: 'आयात', categoryName: 'Cat', subcategoryName: 'Sub', price: 5 + i }));
      const res = await authed(admin.token)(request(app).post('/api/products/bulk')).send({ rows });
      expect(res.status).toBe(403);
      expect(res.body.limit).toBe(code);
      expect(await Product.count({ where: { tenantId: t.id } })).toBe(0);
    }
  });

  it('limits team members but not customers when giving someone a staff role', async () => {
    const t = await tenantOn(await withLimits({ maxUsers: 2 }));
    const owner = await createUserIn(t.id, { role: 'owner' });
    const a = await createUserIn(t.id, { role: 'customer' });
    const b = await createUserIn(t.id, { role: 'customer' });
    const set = (id, role) => authed(owner.token)(request(app).put(`/api/admin/users/${id}/role`)).send({ role });
    expect((await set(a.id, 'sales')).status).toBe(200);   // owner + sales = 2
    const blocked = await set(b.id, 'manager');            // would be 3
    expect(blocked.status).toBe(403);
    expect(blocked.body.limit).toBe('maxUsers');
    expect((await TenantMembership.findOne({ where: { userId: b.id } })).role).toBe('customer');
  });

  it('limits orders per month but never counts a replayed request', async () => {
    const t = await tenantOn(await withLimits({ maxOrdersPerMonth: 1 }));
    const cust = await createUserIn(t.id, { role: 'customer' });
    const cat = await Category.create({ slug: `c-${uniq()}`, nameEn: 'C', nameHi: 'सी', tenantId: t.id });
    const sub = await Subcategory.create({ slug: `s-${uniq()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: t.id });
    const p = await Product.create({ slug: `p-${uniq()}`, nameEn: 'P', nameHi: 'पी', price: 10, categoryId: cat.id, subcategoryId: sub.id, tenantId: t.id });
    const order = (key) => authed(cust.token)(request(app).post('/api/orders')).send({ orderType: 'now', idempotencyKey: key, items: [{ type: 'product', productId: p.id, qty: 1 }] });
    expect((await order('k1')).status).toBe(201);
    expect((await order('k1')).status).toBe(200);          // replay: returns the same order, not blocked
    const over = await order('k2');
    expect(over.status).toBe(403);
    expect(over.body.limit).toBe('maxOrdersPerMonth');
  });

  it('meters AI usage per month against the plan', async () => {
    const t = await tenantOn(await withLimits({ aiRequestsPerMonth: 2 }));
    await recordUsage(t.id, 'ai_request');
    await assertWithinPlan(t.id, 'ai');
    await recordUsage(t.id, 'ai_request');
    await expect(assertWithinPlan(t.id, 'ai')).rejects.toMatchObject({ code: 'PLAN_LIMIT', limitKey: 'aiRequestsPerMonth' });
    expect((await currentUsage(t.id)).aiRequestsThisMonth).toBe(2);
    // last month's usage does not count against this month
    const t2 = await tenantOn(await withLimits({ aiRequestsPerMonth: 1 }));
    const { UsageRecord } = await import('../models/index.js');
    await UsageRecord.create({ tenantId: t2.id, metric: 'ai_request', quantity: 5, createdAt: new Date(Date.now() - 40 * 86400000) });
    await expect(assertWithinPlan(t2.id, 'ai')).resolves.toBeTruthy();
  });

  it('a lapsed trial gets a grace period, then is restricted; data is kept and an upgrade restores access', async () => {
    const t = await tenantOn('trial', { subscription: { status: 'trial', trialEndsAt: new Date(Date.now() - 2 * 86400000) } });
    expect((await getEntitlements(t.id)).state).toBe('grace');
    await expect(assertWithinPlan(t.id, 'order')).resolves.toBeTruthy();
    await Subscription.update({ trialEndsAt: new Date(Date.now() - (GRACE_DAYS + 1) * 86400000) }, { where: { tenantId: t.id } });
    expect((await getEntitlements(t.id)).state).toBe('restricted');
    await expect(assertWithinPlan(t.id, 'order')).rejects.toMatchObject({ code: 'PLAN_LIMIT', limitKey: 'state' });
    await Subscription.update({ planKey: 'starter', status: 'active', trialEndsAt: null, currentPeriodEnd: new Date(Date.now() + 30 * 86400000) }, { where: { tenantId: t.id } });
    expect((await getEntitlements(t.id)).state).toBe('active');
    await expect(assertWithinPlan(t.id, 'order')).resolves.toBeTruthy();
  });

  it('a suspended or cancelled subscription refuses new usage', async () => {
    for (const status of ['suspended', 'cancelled', 'expired']) {
      const t = await tenantOn('growth', { subscription: { status } });
      await expect(assertWithinPlan(t.id, 'product')).rejects.toBeInstanceOf(PlanLimitError);
    }
  });

  it('a downgrade never deletes data: the tenant is over the new limit but keeps everything', async () => {
    const t = await tenantOn('growth');
    const cat = await Category.create({ slug: `c-${uniq()}`, nameEn: 'C', nameHi: 'सी', tenantId: t.id });
    const sub = await Subcategory.create({ slug: `s-${uniq()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: t.id });
    for (let i = 0; i < 3; i += 1) await Product.create({ slug: `p-${uniq()}`, nameEn: 'P', nameHi: 'पी', price: 10, categoryId: cat.id, subcategoryId: sub.id, tenantId: t.id });
    await Subscription.update({ planKey: await withLimits({ maxProducts: 1 }) }, { where: { tenantId: t.id } });
    await expect(assertWithinPlan(t.id, 'product')).rejects.toMatchObject({ limitKey: 'maxProducts' });
    expect(await Product.count({ where: { tenantId: t.id } })).toBe(3);
  });

  it('default plans carry no price until the owner sets one', async () => {
    const plans = await Plan.findAll();
    expect(plans.filter((p) => ['trial', 'starter', 'growth', 'internal'].includes(p.key)).every((p) => p.priceMonthly === null)).toBe(true);
    expect(await Plan.count({ where: { key: ['internal', 'trial', 'starter', 'growth'] } })).toBe(4);
  });
});
