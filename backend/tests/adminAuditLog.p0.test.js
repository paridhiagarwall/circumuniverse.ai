import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedCategory, seedProduct, authed } from './helpers.js';
import { AdminAuditLog, Category, Subcategory } from '../models/index.js';
import { recordAdminAction } from '../utils/auditLog.js';

const latestFor = (targetId) => AdminAuditLog.findOne({ where: { targetId }, order: [['createdAt', 'DESC']] });

describe('SNE-TC-1350: destructive admin actions are recorded (#171)', () => {
  it('deleting a category records who, what, and the name of what was removed', async () => {
    const admin = await createUser({ role: 'admin' });
    const category = await Category.create({ slug: `cat-${Date.now()}`, nameEn: 'Lubricants', nameHi: 'स्नेहक' });

    const res = await authed(admin.token)(request(app).delete(`/api/categories/${category.id}`));
    expect(res.status).toBe(200);

    const entry = await latestFor(category.id);
    expect(entry).toBeTruthy();
    expect(entry.adminId).toBe(admin.id);
    expect(entry.action).toBe('delete_category');
    expect(entry.targetType).toBe('Category');
    expect(entry.details).toMatchObject({ nameEn: 'Lubricants' });
  });

  it('deleting a subcategory records it too', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category } = await seedCategory();
    const subcategory = await Subcategory.create({ slug: `sub-${Date.now()}`, nameEn: 'Brake Parts', nameHi: 'y', categoryId: category.id });

    const res = await authed(admin.token)(request(app).delete(`/api/categories/subcategories/${subcategory.id}`));
    expect(res.status).toBe(200);

    const entry = await latestFor(subcategory.id);
    expect(entry.action).toBe('delete_subcategory');
    expect(entry.details).toMatchObject({ nameEn: 'Brake Parts', categoryId: category.id });
  });

  it('soft-deleting a product records it too', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ nameEn: 'Test Widget' });

    const res = await authed(admin.token)(request(app).delete(`/api/products/${product.id}`));
    expect(res.status).toBe(200);

    const entry = await latestFor(product.id);
    expect(entry.action).toBe('delete_product');
    expect(entry.details).toMatchObject({ nameEn: 'Test Widget' });
  });

  it('a non-admin cannot delete a category (and nothing is logged)', async () => {
    const user = await createUser();
    const { category } = await seedCategory();
    const res = await authed(user.token)(request(app).delete(`/api/categories/${category.id}`));
    expect(res.status).toBe(403);
    expect(await latestFor(category.id)).toBeNull();
  });

  it('a logging failure never blocks the action it records', async () => {
    const spy = AdminAuditLog.create;
    AdminAuditLog.create = () => { throw new Error('DB write failed'); };
    try {
      const admin = await createUser({ role: 'admin' });
      // Not seedCategory() — that always attaches a subcategory too, which
      // deleteCategory correctly refuses to remove (a real guard, unrelated
      // to this test). A bare category with nothing under it is deletable.
      const category = await Category.create({ slug: `cat-${Date.now()}`, nameEn: 'Empty Category', nameHi: 'y' });
      const res = await authed(admin.token)(request(app).delete(`/api/categories/${category.id}`));
      expect(res.status).toBe(200);
    } finally {
      AdminAuditLog.create = spy;
    }
  });
});

describe('SNE-TC-1351: GET /api/admin/audit-log lists recent actions, admin only', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).get('/api/admin/audit-log'));
    expect(res.status).toBe(403);
  });

  it('lists an entry just recorded, newest first, with the admin who did it', async () => {
    const admin = await createUser({ role: 'admin' });
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const oldId = `p-old-${tag}`;
    const newId = `p-new-${tag}`;
    await recordAdminAction({ adminId: admin.id, action: 'delete_product', targetType: 'Product', targetId: oldId, details: { nameEn: 'Old One' } });
    // createdAt has millisecond resolution; two back-to-back writes can tie.
    await new Promise((resolve) => setTimeout(resolve, 15));
    await recordAdminAction({ adminId: admin.id, action: 'delete_product', targetType: 'Product', targetId: newId, details: { nameEn: 'New One' } });

    // Other test files write audit entries concurrently into the same DB, so
    // "newest overall" is not guaranteed — assert relative order of ours.
    const res = await authed(admin.token)(request(app).get('/api/admin/audit-log?pageSize=200'));
    expect(res.status).toBe(200);
    const ids = res.body.entries.map((e) => e.targetId);
    expect(ids).toContain(newId);
    expect(ids).toContain(oldId);
    expect(ids.indexOf(newId)).toBeLessThan(ids.indexOf(oldId));
    expect(res.body.entries[ids.indexOf(newId)].admin.email).toBe(admin.email);
  });
});
