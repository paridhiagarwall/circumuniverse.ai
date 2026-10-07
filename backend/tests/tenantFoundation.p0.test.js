import { describe, it, expect } from 'vitest';
import { sequelize, Tenant, Category, Order, Product, AppSetting } from '../models/index.js';
import { DEFAULT_TENANT_ID, GLOBAL_MODELS } from '../models/tenantColumn.js';
import { tenantOwnedTables, tablesMissingTenantId, assertTenantSchema } from '../utils/tenantSchemaCheck.js';
import { createUser, seedProduct } from './helpers.js';

describe('Tenant foundation: Tenant 1', () => {
  it('exists after setup with the fixed id', async () => {
    const t = await Tenant.findByPk(DEFAULT_TENANT_ID);
    expect(t).not.toBeNull();
    expect(t.status).toBe('active');
    expect(t.currency).toBe('INR');
    expect(t.timezone).toBe('Asia/Kolkata');
  });

  it('rejects a duplicate slug', async () => {
    await expect(Tenant.create({ slug: 'sne', name: 'Another' })).rejects.toThrow();
  });
});

describe('Tenant foundation: ownership coverage', () => {
  it('every model is either global or carries a NOT NULL tenantId referencing Tenant', () => {
    const bad = [];
    for (const [name, model] of Object.entries(sequelize.models)) {
      if (GLOBAL_MODELS.includes(name)) continue;
      const attr = model.rawAttributes.tenantId;
      // AdminAuditLog is the one table allowed a null tenant: platform-wide events.
      const mayBeNull = name === 'AdminAuditLog';
      if (!attr || (!mayBeNull && attr.allowNull !== false) || attr.references?.model !== 'Tenant') bad.push(name);
    }
    expect(bad).toEqual([]);
  });

  it('global models do not carry a tenantId', () => {
    const wrong = GLOBAL_MODELS.filter((n) => sequelize.models[n]?.rawAttributes.tenantId);
    expect(wrong).toEqual([]);
  });

  it('the database has tenantId on every tenant-owned table', async () => {
    expect(await tablesMissingTenantId()).toEqual([]);
    await expect(assertTenantSchema()).resolves.toBeUndefined();
    expect(tenantOwnedTables().length).toBeGreaterThanOrEqual(25);
  });
});

describe('Tenant foundation: rows belong to Tenant 1 until tenant resolution lands', () => {
  it('assigns Tenant 1 to rows created without an explicit tenant', async () => {
    const category = await Category.create({ slug: `c-${Date.now()}`, nameEn: 'C', nameHi: 'सी' });
    expect(category.tenantId).toBe(DEFAULT_TENANT_ID);
    const user = await createUser();
    const product = await seedProduct();
    expect((await Product.findByPk(product.id)).tenantId).toBe(DEFAULT_TENANT_ID);
    expect(user).toBeTruthy();
  });

  it('refuses a tenantId that does not exist (foreign key)', async () => {
    await expect(
      Category.create({ slug: `bad-${Date.now()}`, nameEn: 'X', nameHi: 'एक्स', tenantId: 'no-such-tenant' })
    ).rejects.toThrow();
  });

  it('keeps existing orders and settings queryable with the new column', async () => {
    expect(await Order.count()).toBeGreaterThanOrEqual(0);
    expect(await AppSetting.count()).toBeGreaterThanOrEqual(0);
  });
});
