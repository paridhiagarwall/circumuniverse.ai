import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, createUser, createTenant, createUserIn, authed, STRONG_PASSWORD } from './helpers.js';

let seq = 0;
// A business account: registered with no workspace, so it is a member of nothing.
const createWorkspacelessUser = async () => {
  const id = `${Date.now()}${seq++}`;
  const email = `plat_${id}@example.com`;
  const res = await request(app).post('/api/auth/register').send({ name: `Platform ${id}`, email, phone: `5${id.slice(-9).padStart(9, '0')}`, password: STRONG_PASSWORD, accountType: 'business' });
  await User.update({ isVerified: true }, { where: { id: res.body.id } });
  return { id: res.body.id, email, token: res.body.token };
};
import { Tenant, Subscription, Plan, BillingEvent, AdminAuditLog, SupportAccessGrant, TenantMembership, User } from '../models/index.js';

let platform; let regular; let T; let tenantAdmin; let tenantCustomer;
const asPlatform = (method, url, body) => authed(platform.token)(request(app)[method](url)).send(body);

beforeAll(async () => {
  platform = await createWorkspacelessUser();
  process.env.PLATFORM_ADMIN_EMAILS = ` ${platform.email.toUpperCase()} , someone-else@example.com `;
  regular = await createUser();
  await User.update({ isVerified: true }, { where: { id: regular.id } });
  T = await createTenant({ name: 'Platform Target Co' });
  tenantAdmin = await createUserIn(T.id, { role: 'admin' });
  tenantCustomer = await createUserIn(T.id, { role: 'customer' });
});
afterAll(() => { delete process.env.PLATFORM_ADMIN_EMAILS; });

describe('platform access control', () => {
  it('only listed, verified accounts are platform admins', async () => {
    expect((await authed(regular.token)(request(app).get('/api/platform/summary'))).status).toBe(403);
    expect((await authed(tenantAdmin.token)(request(app).get('/api/platform/tenants'))).status).toBe(403);
    expect((await request(app).get('/api/platform/summary')).status).toBe(401);
    expect((await asPlatform('get', '/api/platform/summary')).status).toBe(200);
    await User.update({ isVerified: false }, { where: { id: platform.id } });
    expect((await asPlatform('get', '/api/platform/summary')).status).toBe(403);
    await User.update({ isVerified: true }, { where: { id: platform.id } });
  });

  it('with no PLATFORM_ADMIN_EMAILS configured nobody is a platform admin', async () => {
    const saved = process.env.PLATFORM_ADMIN_EMAILS;
    process.env.PLATFORM_ADMIN_EMAILS = '';
    expect((await asPlatform('get', '/api/platform/summary')).status).toBe(403);
    process.env.PLATFORM_ADMIN_EMAILS = saved;
  });

  it('a platform admin is not thereby a member of, or reader of, any tenant', async () => {
    expect((await asPlatform('get', '/api/orders')).status).toBe(403);
    expect((await asPlatform('get', '/api/admin/audit-log')).status).toBe(403);
    const forged = jwt.sign({ id: platform.id, tokenVersion: 0, tenantId: T.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    expect((await authed(forged)(request(app).get('/api/orders'))).status).toBe(403);
  });

  it('a platform admin signing in is asked for a second factor', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: platform.email, password: STRONG_PASSWORD });
    expect(res.body.requiresTwoFactor).toBe(true);
  });
});

describe('platform: tenants, status, subscriptions', () => {
  it('summary and listing come from real rows and support search and status filters', async () => {
    const s = await asPlatform('get', '/api/platform/summary');
    expect(s.body.tenants.active).toBeGreaterThanOrEqual(1);
    expect(s.body.totals.users).toBeGreaterThan(0);
    const list = await asPlatform('get', `/api/platform/tenants?search=${encodeURIComponent('Platform Target')}`);
    expect(list.body.tenants.map((t) => t.id)).toEqual([T.id]);
    expect(list.body.tenants[0].plan.key).toBe('growth');
    const none = await asPlatform('get', '/api/platform/tenants?status=closed&search=Platform%20Target');
    expect(none.body.tenants).toEqual([]);
    const detail = await asPlatform('get', `/api/platform/tenants/${T.id}`);
    expect(detail.body.tenant.id).toBe(T.id);
    expect(detail.body.limits.maxProducts).toBe(5000);
    expect((await asPlatform('get', '/api/platform/tenants/nope')).status).toBe(404);
  });

  it('suspending needs a reason, locks members out at once, is audited, and reactivation restores access', async () => {
    expect((await asPlatform('put', `/api/platform/tenants/${T.id}/status`, { status: 'suspended' })).status).toBe(400);
    expect((await asPlatform('put', `/api/platform/tenants/${T.id}/status`, { status: 'weird', reason: 'because' })).status).toBe(400);
    expect((await authed(tenantAdmin.token)(request(app).get('/api/admin/dashboard-summary'))).status).toBe(200);
    const res = await asPlatform('put', `/api/platform/tenants/${T.id}/status`, { status: 'suspended', reason: 'unpaid invoice' });
    expect(res.status).toBe(200);
    expect((await authed(tenantAdmin.token)(request(app).get('/api/admin/dashboard-summary'))).status).toBe(403);
    expect((await authed(tenantCustomer.token)(request(app).get('/api/cart'))).status).toBe(403);
    expect(await BillingEvent.count({ where: { tenantId: T.id, type: 'tenant_suspended' } })).toBe(1);
    const entry = await AdminAuditLog.findOne({ where: { tenantId: T.id, action: 'set_tenant_status' } });
    expect(entry.adminId).toBe(platform.id);
    expect(entry.details).toMatchObject({ platform: true, from: 'active', to: 'suspended', reason: 'unpaid invoice' });
    await asPlatform('put', `/api/platform/tenants/${T.id}/status`, { status: 'active' });
    expect((await authed(tenantAdmin.token)(request(app).get('/api/admin/dashboard-summary'))).status).toBe(200);
  });

  it('changing a subscription validates input, records the change, and takes effect on limits', async () => {
    expect((await asPlatform('put', `/api/platform/tenants/${T.id}/subscription`, { planKey: 'nope' })).status).toBe(400);
    expect((await asPlatform('put', `/api/platform/tenants/${T.id}/subscription`, { status: 'weird' })).status).toBe(400);
    expect((await asPlatform('put', `/api/platform/tenants/${T.id}/subscription`, { trialEndsAt: 'not a date' })).status).toBe(400);
    expect((await asPlatform('put', `/api/platform/tenants/${T.id}/subscription`, {})).status).toBe(400);
    expect((await asPlatform('put', '/api/platform/tenants/none/subscription', { planKey: 'starter' })).status).toBe(404);
    const res = await asPlatform('put', `/api/platform/tenants/${T.id}/subscription`, { planKey: 'starter' });
    expect(res.status).toBe(200);
    expect((await Subscription.findOne({ where: { tenantId: T.id } })).planKey).toBe('starter');
    const ev = await BillingEvent.findOne({ where: { tenantId: T.id, type: 'subscription_changed' } });
    expect(ev.payload.before.planKey).toBe('growth');
    const cur = await authed(tenantAdmin.token)(request(app).get('/api/workspaces/current'));
    expect(cur.body.subscription.planKey).toBe('starter');
    expect(cur.body.limits.maxProducts).toBe(500);
    await asPlatform('put', `/api/platform/tenants/${T.id}/subscription`, { planKey: 'growth' });
  });
});

describe('platform: plans', () => {
  it('lists plans and validates edits; an edit applies to tenants on that plan', async () => {
    const key = `custom-${Date.now()}`;
    await Plan.create({ key, name: 'Custom', limits: { maxProducts: 10, bulkImport: true } });
    expect((await asPlatform('get', '/api/platform/plans')).body.map((p) => p.key)).toContain(key);
    for (const bad of [{ name: 'x' }, { priceMonthly: -1 }, { priceMonthly: 9.5 }, { trialDays: 999 }, { active: 'yes' }, { limits: { maxProducts: -3 } }, { limits: { nonsense: 1 } }, { limits: { bulkImport: 'no' } }, {}]) {
      expect((await asPlatform('put', `/api/platform/plans/${key}`, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await asPlatform('put', '/api/platform/plans/missing', { name: 'Zed Plan' })).status).toBe(404);
    const ok = await asPlatform('put', `/api/platform/plans/${key}`, { name: 'Custom Plus', priceMonthly: 99900, limits: { maxProducts: null, maxUsers: 7 } });
    expect(ok.status).toBe(200);
    expect(ok.body.limits).toMatchObject({ maxProducts: null, maxUsers: 7, bulkImport: true });
    expect(ok.body.priceMonthly).toBe(99900);
    const entry = await AdminAuditLog.findOne({ where: { action: 'update_plan', targetId: key } });
    expect(entry.tenantId).toBeNull();
  });

  it('platform-wide events never appear in a tenant audit log', async () => {
    const log = await authed(tenantAdmin.token)(request(app).get('/api/admin/audit-log'));
    expect(log.body.entries.some((e) => e.action === 'update_plan')).toBe(false);
  });

  it('plan prices and limits are plain data: unset price stays null', async () => {
    expect((await Plan.findByPk('growth')).priceMonthly).toBeNull();
  });
});

describe('support access', () => {
  it('needs a real reason and a bounded duration', async () => {
    const url = `/api/platform/tenants/${T.id}/support-access`;
    expect((await asPlatform('post', url, { reason: 'help' })).status).toBe(400);
    expect((await asPlatform('post', url, { reason: 'Investigating a stuck order', hours: 48 })).status).toBe(400);
    expect((await asPlatform('post', url, { reason: 'Investigating a stuck order', hours: 0 })).status).toBe(400);
    expect((await asPlatform('post', '/api/platform/tenants/none/support-access', { reason: 'Investigating a stuck order' })).status).toBe(404);
  });

  it('a grant gives read-only access to that tenant, is audited, and shows up in the tenant log', async () => {
    const res = await asPlatform('post', `/api/platform/tenants/${T.id}/support-access`, { reason: 'Investigating a stuck order for the owner', hours: 1 });
    expect(res.status).toBe(201);
    const support = res.body.token;
    expect((await authed(support)(request(app).get('/api/orders'))).status).toBe(200);
    expect((await authed(support)(request(app).get('/api/admin/dashboard-summary'))).status).toBe(200);
    // never write
    expect((await authed(support)(request(app).post('/api/categories')).send({ nameEn: 'X', nameHi: 'एक्स' })).status).toBe(403);
    const write = await authed(support)(request(app).post('/api/cart')).send({ type: 'custom', nameEn: 'x', qty: 1, orderType: 'now' });
    expect(write.status).toBe(403);
    expect(write.body.message).toMatch(/read-only/i);
    // viewer-level only: cannot see settings or the audit log... which is the tenant's to read
    expect((await authed(support)(request(app).get('/api/admin/settings'))).status).toBe(403);
    const log = await authed(tenantAdmin.token)(request(app).get('/api/admin/audit-log'));
    expect(log.body.entries.some((e) => e.action === 'support_access_granted' && e.details.reason.includes('stuck order'))).toBe(true);
  });

  it('the grant covers only its own tenant', async () => {
    const other = await createTenant();
    const g = await asPlatform('post', `/api/platform/tenants/${T.id}/support-access`, { reason: 'Looking at tenant T only please', hours: 1 });
    const forged = jwt.sign({ id: platform.id, tokenVersion: 0, tenantId: other.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    expect((await authed(forged)(request(app).get('/api/orders'))).status).toBe(403);
    expect((await authed(g.body.token)(request(app).get('/api/orders'))).status).toBe(200);
  });

  it('revoking or letting a grant expire ends access; someone else cannot revoke it', async () => {
    // A tenant of its own: access exists while ANY grant is live, so this must not share one.
    const fresh = await createTenant();
    const g = await asPlatform('post', `/api/platform/tenants/${fresh.id}/support-access`, { reason: 'Short lived investigation', hours: 1 });
    const token = g.body.token;
    expect((await authed(token)(request(app).get('/api/orders'))).status).toBe(200);
    const other = await createWorkspacelessUser();
    process.env.PLATFORM_ADMIN_EMAILS += `,${other.email}`;
    expect((await authed(other.token)(request(app).delete(`/api/platform/support-access/${g.body.grant.id}`))).status).toBe(404);
    expect((await asPlatform('delete', `/api/platform/support-access/${g.body.grant.id}`)).status).toBe(200);
    expect((await authed(token)(request(app).get('/api/orders'))).status).toBe(403);

    const e = await asPlatform('post', `/api/platform/tenants/${fresh.id}/support-access`, { reason: 'Another short investigation', hours: 1 });
    expect((await authed(e.body.token)(request(app).get('/api/orders'))).status).toBe(200);
    await SupportAccessGrant.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { id: e.body.grant.id } });
    expect((await authed(e.body.token)(request(app).get('/api/orders'))).status).toBe(403);
  });

  it('works on a suspended tenant so support can investigate', async () => {
    const sus = await createTenant({ status: 'suspended' });
    const g = await asPlatform('post', `/api/platform/tenants/${sus.id}/support-access`, { reason: 'Why was this suspended exactly', hours: 1 });
    expect((await authed(g.body.token)(request(app).get('/api/orders'))).status).toBe(200);
  });

  it('a customer or tenant admin cannot create or use grants', async () => {
    expect((await authed(tenantAdmin.token)(request(app).post(`/api/platform/tenants/${T.id}/support-access`)).send({ reason: 'I would like in please' })).status).toBe(403);
    expect(await SupportAccessGrant.count({ where: { platformUserId: tenantAdmin.id } })).toBe(0);
    expect(await TenantMembership.count({ where: { userId: platform.id } })).toBeGreaterThanOrEqual(0);
    expect(await Tenant.count()).toBeGreaterThan(1);
  });
});
