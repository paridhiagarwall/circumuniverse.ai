import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { TenantMembership, User, Product, Category, Subcategory } from '../models/index.js';
import { roleHas, ROLES, isStaffRole, legacyRole } from '../utils/permissions.js';

let T; const users = {};
const call = (method, who, url, body) => authed(users[who].token)(request(app)[method](url)).send(body);

beforeAll(async () => {
  T = await createTenant();
  for (const role of ROLES) users[role] = await createUserIn(T.id, { role });
});

describe('permissions table', () => {
  it('only staff roles have back-office access, customers have nothing', () => {
    // 'custom' has no fixed permissions: they come from the member's TenantRole (see customRoles tests)
    for (const r of ROLES.filter((x) => x !== 'custom')) expect(roleHas(r, 'admin.access')).toBe(isStaffRole(r));
    expect(roleHas('custom', 'admin.access')).toBe(false);
    expect(isStaffRole('custom')).toBe(true);
    expect(ROLES.filter((r) => roleHas(r, 'order.refund'))).toEqual(['owner', 'admin', 'finance']);
    expect(roleHas('customer', 'order.read_all')).toBe(false);
    expect(roleHas('nobody', 'admin.access')).toBe(false);
  });
  it('maps staff roles to the two-state value the UI understands', () => {
    expect(legacyRole('manager')).toBe('admin');
    expect(legacyRole('customer')).toBe('user');
  });
});

describe('role-based access on real routes', () => {
  const expectStatus = async (who, method, url, body, ok) => {
    const res = await call(method, who, url, body);
    expect(res.status === 403, `${who} ${method} ${url} -> ${res.status}`).toBe(!ok);
  };

  it('inventory manages stock and products but cannot refund, change settings or manage users', async () => {
    await expectStatus('inventory', 'get', '/api/admin/stock', undefined, true);
    await expectStatus('inventory', 'get', '/api/admin/settings', undefined, false);
    await expectStatus('inventory', 'put', '/api/admin/settings/leadTime', { text: 'x' }, false);
    await expectStatus('inventory', 'get', '/api/admin/users?search=ab', undefined, false);
    await expectStatus('inventory', 'get', '/api/admin/audit-log', undefined, false);
  });

  it('sales answers quotations and customers but cannot touch stock writes or catalogue', async () => {
    await expectStatus('sales', 'get', '/api/admin/quotations/aging', undefined, true);
    await expectStatus('sales', 'get', '/api/admin/customers?search=ab', undefined, true);
    await expectStatus('sales', 'put', '/api/admin/stock/none', { quantity: 1 }, false);
    await expectStatus('sales', 'post', '/api/categories', { nameEn: 'x', nameHi: 'एक्स' }, false);
  });

  it('finance can refund and set HSN codes but cannot edit products', async () => {
    const res = await call('post', 'finance', '/api/orders/none/refund', {});
    expect(res.status).toBe(404); // permitted; the order just does not exist
    await expectStatus('finance', 'put', '/api/admin/hsn/none', { hsnCode: '8708' }, true);
    await expectStatus('finance', 'post', '/api/products', { nameEn: 'x' }, false);
  });

  it('viewer reads but never writes', async () => {
    await expectStatus('viewer', 'get', '/api/admin/dashboard-summary', undefined, true);
    await expectStatus('viewer', 'get', '/api/admin/stock', undefined, true);
    await expectStatus('viewer', 'put', '/api/admin/stock/none', { quantity: 1 }, false);
    await expectStatus('viewer', 'put', '/api/orders/bulk/status', { orderIds: [], status: 'Processing' }, false);
  });

  it('customer is refused every back-office route', async () => {
    for (const [m, u] of [['get', '/api/admin/stock'], ['get', '/api/admin/dashboard-summary'], ['get', '/api/admin/audit-log'], ['put', '/api/orders/x/refund']]) {
      expect((await call(m, 'customer', u)).status).toBe(m === 'put' ? 404 : 403);
    }
  });

  it('owner and admin can do everything the table grants, e.g. read the audit log', async () => {
    expect((await call('get', 'owner', '/api/admin/audit-log')).status).toBe(200);
    expect((await call('get', 'admin', '/api/admin/audit-log')).status).toBe(200);
  });
});

describe('role assignment', () => {
  it('an admin can assign any non-owner role and it takes effect on the next request', async () => {
    const target = await createUserIn(T.id, { role: 'customer' });
    const res = await call('put', 'admin', `/api/admin/users/${target.id}/role`, { role: 'sales' });
    expect(res.status).toBe(200);
    expect(res.body.workspaceRole).toBe('sales');
    expect((await authed(target.token)(request(app).get('/api/admin/quotations/aging'))).status).toBe(200);
    expect((await User.findByPk(target.id)).role).toBe('admin');
  });

  it('an admin cannot grant ownership or change an owner; an owner can', async () => {
    const target = await createUserIn(T.id, { role: 'customer' });
    const owner = await createUserIn(T.id, { role: 'owner' });
    expect((await call('put', 'admin', `/api/admin/users/${target.id}/role`, { role: 'owner' })).status).toBe(403);
    expect((await call('put', 'admin', `/api/admin/users/${owner.id}/role`, { role: 'customer' })).status).toBe(403);
    expect((await call('put', 'owner', `/api/admin/users/${target.id}/role`, { role: 'owner' })).status).toBe(200);
    expect((await call('put', 'owner', `/api/admin/users/${target.id}/role`, { role: 'admin' })).status).toBe(200);
  });

  it('the last owner of a workspace cannot be demoted', async () => {
    const solo = await createTenant();
    const onlyOwner = await createUserIn(solo.id, { role: 'owner' });
    const secondOwner = await createUserIn(solo.id, { role: 'owner' });
    const ask = (actor, targetId, role) => authed(actor.token)(request(app).put(`/api/admin/users/${targetId}/role`)).send({ role });
    expect((await ask(secondOwner, onlyOwner.id, 'admin')).status).toBe(200); // two owners: allowed
    expect((await ask(onlyOwner, secondOwner.id, 'admin')).status).toBe(403); // demoted owner is now only an admin
    // secondOwner is the only owner left; nobody else can demote them, and they cannot change themselves
    expect((await ask(secondOwner, secondOwner.id, 'admin')).status).toBe(400);
    expect(await TenantMembership.count({ where: { tenantId: solo.id, role: 'owner' } })).toBe(1);
  });

  it('rejects an unknown role and does not accept the old value in a way that grants more', async () => {
    const target = await createUserIn(T.id, { role: 'customer' });
    expect((await call('put', 'admin', `/api/admin/users/${target.id}/role`, { role: 'superuser' })).status).toBe(400);
    const legacy = await call('put', 'admin', `/api/admin/users/${target.id}/role`, { role: 'user' });
    expect(legacy.status).toBe(200);
    expect(legacy.body.workspaceRole).toBe('customer');
  });
});

describe('legacy User.role no longer grants access', () => {
  it('a customer membership stays a customer even if the legacy column says admin', async () => {
    const u = await createUserIn(T.id, { role: 'customer', userRole: 'admin' });
    expect((await authed(u.token)(request(app).get('/api/admin/audit-log'))).status).toBe(403);
    expect((await authed(u.token)(request(app).get('/api/auth/me'))).body.role).toBe('user');
  });

  it('a staff membership is admin even if the legacy column says user', async () => {
    const u = await createUserIn(T.id, { role: 'manager', userRole: 'user' });
    expect((await authed(u.token)(request(app).get('/api/admin/dashboard-summary'))).status).toBe(200);
    expect((await authed(u.token)(request(app).get('/api/auth/me'))).body.role).toBe('admin');
  });
});
