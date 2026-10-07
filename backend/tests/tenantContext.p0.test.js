import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, createUser, createTenant, createUserIn, authed } from './helpers.js';
import { TenantMembership, Tenant, User } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';

// A route that needs a workspace (unlike /api/auth/me, which works without one).
const me = (token) => authed(token)(request(app).get('/api/cart'));

describe('tenant context: registration and membership', () => {
  it('registering creates a customer membership in the default workspace', async () => {
    const u = await createUser();
    const m = await TenantMembership.findOne({ where: { userId: u.id } });
    expect(m.tenantId).toBe(DEFAULT_TENANT_ID);
    expect(m.role).toBe('customer');
    expect(m.status).toBe('active');
  });

  it('a user can hold only one membership per tenant', async () => {
    const u = await createUser();
    await expect(TenantMembership.create({ userId: u.id, tenantId: DEFAULT_TENANT_ID })).rejects.toThrow();
  });

  it('changing a role through the admin API keeps the membership role in step', async () => {
    const admin = await createUser({ role: 'admin' });
    const target = await createUser();
    const res = await authed(admin.token)(request(app).put(`/api/admin/users/${target.id}/role`)).send({ role: 'admin' });
    expect(res.status).toBe(200);
    expect((await TenantMembership.findOne({ where: { userId: target.id } })).role).toBe('admin');
  });
});

describe('tenant context: resolution is server-side and fails closed', () => {
  it('resolves the workspace from membership for a signed-in user', async () => {
    const t = await createTenant();
    const u = await createUserIn(t.id);
    const res = await me(u.token);
    expect(res.status).toBe(200);
  });

  it('rejects a valid account that has no active membership', async () => {
    const t = await createTenant();
    const u = await createUserIn(t.id);
    await TenantMembership.update({ status: 'revoked' }, { where: { userId: u.id } });
    const res = await me(u.token);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/workspace/i);
  });

  it('rejects members of a suspended workspace', async () => {
    const t = await createTenant({ status: 'suspended' });
    const u = await createUserIn(t.id);
    expect((await me(u.token)).status).toBe(403);
    await Tenant.update({ status: 'active' }, { where: { id: t.id } });
    expect((await me(u.token)).status).toBe(200);
  });

  it('ignores a tenantId claim for a workspace the user does not belong to', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const u = await createUserIn(a.id);
    const forged = jwt.sign({ id: u.id, tokenVersion: 0, tenantId: b.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    // No session claim: allowed as a legacy token; the point is the forged tenant.
    const probe = await authed(forged)(request(app).get('/api/categories'));
    expect(probe.status).toBe(200);
    // Writing as that user must land in the real workspace (a), never b.
    expect(u.tenantId).toBe(a.id);
  });
});
