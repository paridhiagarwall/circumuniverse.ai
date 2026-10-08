import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { TenantMembership, TenantRole, AdminAuditLog } from '../models/index.js';

const api = (m, who, url, body) => authed(who.token)(request(app)[m](url)).send(body);

describe('custom roles', () => {
  let T; let owner; let admin; let manager; let cust; let O; let otherAdmin; let otherCust;
  beforeAll(async () => {
    T = await createTenant();
    owner = await createUserIn(T.id, { role: 'owner' });
    admin = await createUserIn(T.id, { role: 'admin' });
    manager = await createUserIn(T.id, { role: 'manager' });
    cust = await createUserIn(T.id, { role: 'customer' });
    O = await createTenant();
    otherAdmin = await createUserIn(O.id, { role: 'admin' });
    otherCust = await createUserIn(O.id, { role: 'customer' });
  });

  it('only people who can manage users may define roles', async () => {
    expect((await api('post', manager, '/api/admin/roles', { name: 'Packer', permissions: ['stock.read'] })).status).toBe(403);
    expect((await api('get', cust, '/api/admin/roles')).status).toBe(403);
    const ok = await api('post', admin, '/api/admin/roles', { name: 'Packer', permissions: ['stock.read', 'order.read_all'] });
    expect(ok.status).toBe(201);
    expect(ok.body.permissions).toEqual(['admin.access', 'stock.read', 'order.read_all']); // back-office access is always included
    expect(await AdminAuditLog.count({ where: { tenantId: T.id, action: 'create_role' } })).toBe(1);
  });

  it('validates names and permissions', async () => {
    for (const body of [{ name: 'x', permissions: [] }, { name: 'admin', permissions: [] }, { name: 'Viewer', permissions: [] }, { name: 'Good', permissions: ['rule.the.world'] }, { name: 'Good', permissions: 'stock.read' }, { name: 'Good', permissions: [5] }]) {
      expect((await api('post', admin, '/api/admin/roles', body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await api('post', admin, '/api/admin/roles', { name: 'Packer', permissions: [] })).status).toBe(409);
  });

  it('a member with a custom role gets exactly those permissions and nothing more', async () => {
    const role = (await api('post', admin, '/api/admin/roles', { name: 'Stock only', permissions: ['stock.read'] })).body;
    const worker = await createUserIn(T.id, { role: 'customer' });
    const set = await api('put', admin, `/api/admin/users/${worker.id}/role`, { role: 'custom', roleId: role.id });
    expect(set.status).toBe(200);
    expect(set.body.workspaceRole).toBe('custom');
    expect((await api('get', worker, '/api/admin/stock')).status).toBe(200);                // has stock.read
    expect((await api('get', worker, '/api/admin/audit-log')).status).toBe(403);        // lacks audit.read
    expect((await api('post', worker, '/api/admin/roles', { name: 'Evil', permissions: [] })).status).toBe(403);
    const me = await api('get', worker, '/api/auth/me');
    expect(me.body.role).toBe('admin');                // staff in the old two-state vocabulary
    expect(me.body.workspace.role).toBe('custom');
  });

  it('editing a role changes what its members can do straight away', async () => {
    const role = (await api('post', admin, '/api/admin/roles', { name: 'Auditor', permissions: ['audit.read'] })).body;
    const w = await createUserIn(T.id, { role: 'customer' });
    await api('put', admin, `/api/admin/users/${w.id}/role`, { role: 'custom', roleId: role.id });
    expect((await api('get', w, '/api/admin/audit-log')).status).toBe(200);
    await api('put', admin, `/api/admin/roles/${role.id}`, { permissions: ['stock.read'] });
    expect((await api('get', w, '/api/admin/audit-log')).status).toBe(403);
  });

  it('a role cannot be deleted while it is in use, and a deleted role leaves nobody with access', async () => {
    const role = (await api('post', admin, '/api/admin/roles', { name: 'Temp role', permissions: ['stock.read'] })).body;
    const w = await createUserIn(T.id, { role: 'customer' });
    await api('put', admin, `/api/admin/users/${w.id}/role`, { role: 'custom', roleId: role.id });
    expect((await api('delete', admin, `/api/admin/roles/${role.id}`)).status).toBe(409);
    await api('put', admin, `/api/admin/users/${w.id}/role`, { role: 'customer' });
    expect((await TenantMembership.findOne({ where: { userId: w.id, tenantId: T.id } })).roleId).toBeNull();
    expect((await api('delete', admin, `/api/admin/roles/${role.id}`)).status).toBe(200);
  });

  it('a custom role whose definition is missing grants nothing', async () => {
    const role = (await api('post', admin, '/api/admin/roles', { name: 'Ghost', permissions: ['stock.read'] })).body;
    const w = await createUserIn(T.id, { role: 'customer' });
    await api('put', admin, `/api/admin/users/${w.id}/role`, { role: 'custom', roleId: role.id });
    await TenantRole.update({ permissions: [] }, { where: { id: role.id } });
    expect((await api('get', w, '/api/admin/stock')).status).toBe(403);
  });

  it('nobody can assign a role that can do more than they can', async () => {
    const limited = (await api('post', admin, '/api/admin/roles', { name: 'People manager', permissions: ['user.manage'] })).body;
    const pm = await createUserIn(T.id, { role: 'customer' });
    await api('put', admin, `/api/admin/users/${pm.id}/role`, { role: 'custom', roleId: limited.id });
    const target = await createUserIn(T.id, { role: 'customer' });
    // pm may manage users, but cannot hand out admin (holds every permission) or grant what it lacks
    expect((await api('put', pm, `/api/admin/users/${target.id}/role`, { role: 'admin' })).status).toBe(403);
    expect((await api('post', pm, '/api/admin/roles', { name: 'Refunder', permissions: ['order.refund'] })).status).toBe(400);
    expect((await api('put', pm, `/api/admin/users/${target.id}/role`, { role: 'viewer' })).status).toBe(403); // viewer reads orders; pm cannot
  });

  it('a role from another workspace cannot be used or seen', async () => {
    const mine = (await api('post', admin, '/api/admin/roles', { name: 'Mine only', permissions: ['stock.read'] })).body;
    const theirs = (await api('post', otherAdmin, '/api/admin/roles', { name: 'Theirs', permissions: ['stock.read'] })).body;
    expect((await api('get', otherAdmin, '/api/admin/roles')).body.roles.map((r) => r.id)).not.toContain(mine.id);
    expect((await api('put', otherAdmin, `/api/admin/roles/${mine.id}`, { name: 'Hijack' })).status).toBe(404);
    expect((await api('delete', otherAdmin, `/api/admin/roles/${mine.id}`)).status).toBe(404);
    // assigning a role id that belongs to another workspace is refused
    expect((await api('put', admin, `/api/admin/users/${cust.id}/role`, { role: 'custom', roleId: theirs.id })).status).toBe(400);
    expect((await api('put', otherAdmin, `/api/admin/users/${otherCust.id}/role`, { role: 'custom', roleId: mine.id })).status).toBe(400);
    expect((await api('put', admin, `/api/admin/users/${cust.id}/role`, { role: 'custom' })).status).toBe(400); // roleId required
  });

  it('even a forged roleId in the database cannot leak another workspace\'s permissions', async () => {
    const theirs = (await api('post', otherAdmin, '/api/admin/roles', { name: 'Powerful', permissions: ['stock.read', 'audit.read'] })).body;
    const w = await createUserIn(T.id, { role: 'customer' });
    await TenantMembership.update({ role: 'custom', roleId: theirs.id }, { where: { userId: w.id, tenantId: T.id } });
    expect((await api('get', w, '/api/admin/audit-log')).status).toBe(403);
  });
});
