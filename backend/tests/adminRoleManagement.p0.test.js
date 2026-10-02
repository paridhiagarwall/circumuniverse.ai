import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { AdminAuditLog, User } from '../models/index.js';

describe('SNE-TC-1390: PUT /api/admin/users/:id/role (#81)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const other = await createUser();
    const res = await authed(user.token)(request(app).put(`/api/admin/users/${other.id}/role`)).send({ role: 'admin' });
    expect(res.status).toBe(403);
  });

  it('promotes a user to admin, records it, and the new admin can use admin routes at once', async () => {
    const admin = await createUser({ role: 'admin' });
    const target = await createUser();

    const res = await authed(admin.token)(request(app).put(`/api/admin/users/${target.id}/role`)).send({ role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('admin');

    const entry = await AdminAuditLog.findOne({ where: { targetId: target.id, action: 'change_user_role' } });
    expect(entry.adminId).toBe(admin.id);
    expect(entry.details).toMatchObject({ from: 'user', to: 'admin' });

    const check = await authed(target.token)(request(app).get('/api/admin/audit-log'));
    expect(check.status).toBe(200);
  });

  it('demotes an admin and revokes admin access immediately', async () => {
    const admin = await createUser({ role: 'admin' });
    const target = await createUser({ role: 'admin' });

    const res = await authed(admin.token)(request(app).put(`/api/admin/users/${target.id}/role`)).send({ role: 'user' });
    expect(res.status).toBe(200);

    const check = await authed(target.token)(request(app).get('/api/admin/audit-log'));
    expect(check.status).toBe(403);
  });

  it('refuses to change your own role', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).put(`/api/admin/users/${admin.id}/role`)).send({ role: 'user' });
    expect(res.status).toBe(400);
    expect((await User.findByPk(admin.id)).role).toBe('admin');
  });

  it('rejects an invalid role and 404s an unknown user', async () => {
    const admin = await createUser({ role: 'admin' });
    const target = await createUser();
    const bad = await authed(admin.token)(request(app).put(`/api/admin/users/${target.id}/role`)).send({ role: 'superuser' });
    expect(bad.status).toBe(400);
    const missing = await authed(admin.token)(request(app).put('/api/admin/users/nope/role')).send({ role: 'admin' });
    expect(missing.status).toBe(404);
  });
});

describe('SNE-TC-1391: GET /api/admin/users searches all roles (#81)', () => {
  it('finds both customers and admins by email, admin-only', async () => {
    const admin = await createUser({ role: 'admin' });
    const other = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).get(`/api/admin/users?search=${encodeURIComponent(other.email)}`));
    expect(res.status).toBe(200);
    expect(res.body.users.find((u) => u.id === other.id).role).toBe('admin');

    const customer = await createUser();
    const denied = await authed(customer.token)(request(app).get('/api/admin/users?search=ab'));
    expect(denied.status).toBe(403);
  });
});
