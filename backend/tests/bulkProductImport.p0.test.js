import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedCategory, authed } from './helpers.js';
import { Product, AdminAuditLog } from '../models/index.js';

const rowFor = (cat, sub, over = {}) => ({
  nameEn: `Bulk Item ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  nameHi: 'आइटम', categoryName: cat.nameEn, subcategoryName: sub.nameEn, price: 100, mrp: 120, sku: 'S1', brand: 'Acme', inStock: 'yes', ...over
});

const setup = async () => {
  const admin = await createUser({ role: 'admin' });
  const { category, subcategory } = await seedCategory();
  return { admin, category, subcategory };
};

describe('SNE-TC-1480: POST /api/products/bulk (#86)', () => {
  it('is admin-only', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).post('/api/products/bulk')).send({ rows: [{}] });
    expect(res.status).toBe(403);
  });

  it('dry run validates every row and writes nothing', async () => {
    const { admin, category, subcategory } = await setup();
    const good = rowFor(category, subcategory);
    const res = await authed(admin.token)(request(app).post('/api/products/bulk')).send({
      dryRun: true,
      rows: [good, rowFor(category, subcategory, { price: -5 }), rowFor(category, subcategory, { categoryName: 'Nope' })]
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ dryRun: true, valid: 1, invalid: 2 });
    expect(res.body.results[1].errors[0]).toMatch(/price/);
    expect(res.body.results[2].errors[0]).toMatch(/category "Nope" not found/);
    expect(await Product.count({ where: { nameEn: good.nameEn } })).toBe(0);
  });

  it('imports valid rows, skips invalid ones, matches category names case-insensitively, and audits it', async () => {
    const { admin, category, subcategory } = await setup();
    const a = rowFor(category, subcategory, { categoryName: category.nameEn.toUpperCase(), inStock: 'no' });
    const bad = rowFor(category, subcategory, { mrp: 10 });
    const res = await authed(admin.token)(request(app).post('/api/products/bulk')).send({ rows: [a, bad] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ imported: 1, valid: 1, invalid: 1 });

    const created = await Product.findOne({ where: { nameEn: a.nameEn } });
    expect(created.inStock).toBe(false);
    expect(created.categoryId).toBe(category.id);
    expect(await Product.count({ where: { nameEn: bad.nameEn } })).toBe(0);

    const log = await AdminAuditLog.findOne({ where: { action: 'bulk_import_products', adminId: admin.id } });
    expect(log.details).toMatchObject({ imported: 1, skipped: 1 });
  });

  it('gives two same-named rows in one file distinct slugs', async () => {
    const { admin, category, subcategory } = await setup();
    const name = `Twin ${Date.now()}`;
    const res = await authed(admin.token)(request(app).post('/api/products/bulk')).send({
      rows: [rowFor(category, subcategory, { nameEn: name }), rowFor(category, subcategory, { nameEn: name })]
    });
    expect(res.body.imported).toBe(2);
    const slugs = (await Product.findAll({ where: { nameEn: name } })).map((p) => p.slug);
    expect(new Set(slugs).size).toBe(2);
  });

  it('rejects an empty or oversized batch', async () => {
    const { admin } = await setup();
    expect((await authed(admin.token)(request(app).post('/api/products/bulk')).send({ rows: [] })).status).toBe(400);
    const big = Array.from({ length: 501 }, () => ({}));
    expect((await authed(admin.token)(request(app).post('/api/products/bulk')).send({ rows: big })).status).toBe(400);
  });
});
