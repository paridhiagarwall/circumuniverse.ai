import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, seedCategory } from './helpers.js';
import { Product } from '../models/index.js';
import { hasDevanagari } from '../utils/devanagari.js';

const body = (category, subcategory, over = {}) => ({
  nameEn: `Brake Pad ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  nameHi: 'ब्रेक पैड',
  categoryId: category.id,
  subcategoryId: subcategory.id,
  price: 500,
  ...over,
});
const auth = (admin) => ({ Authorization: `Bearer ${admin.token}` });

describe('hasDevanagari', () => {
  it('accepts Hindi letters, including mixed with Latin codes and digits', () => {
    expect(hasDevanagari('ब्रेक पैड')).toBe(true);
    expect(hasDevanagari('एनबीसी इंजन ऑयल 20W-40 5L')).toBe(true);
  });
  it('rejects English-only, blank and non-string values', () => {
    expect(hasDevanagari('Brake Pad')).toBe(false);
    expect(hasDevanagari('20W-40')).toBe(false);
    expect(hasDevanagari('')).toBe(false);
    expect(hasDevanagari(undefined)).toBe(false);
  });
});

describe('product Hindi name must be written in Hindi letters', () => {
  it('creates a product whose Hindi name is the transliterated English name', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const res = await request(app).post('/api/products').set(auth(admin)).send(body(category, subcategory));
    expect(res.status).toBe(201);
    expect(res.body.nameHi).toBe('ब्रेक पैड');
  });

  it('rejects an English-only Hindi name on create, with guidance', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const res = await request(app).post('/api/products').set(auth(admin)).send(body(category, subcategory, { nameHi: 'Brake Pad' }));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Hindi letters/);
  });

  it('rejects an English-only Hindi name on update but still allows other edits without one', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct();
    const bad = await request(app).put(`/api/products/${product.id}`).set(auth(admin)).send({ nameHi: 'Oil Filter' });
    expect(bad.status).toBe(400);
    const ok = await request(app).put(`/api/products/${product.id}`).set(auth(admin)).send({ price: 123 });
    expect(ok.status).toBe(200);
    expect((await Product.findByPk(product.id)).nameHi).toBe(product.nameHi);
  });

  it('bulk import reports a row with a missing or English-only Hindi name and does not fall back to the English name', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const row = (nameHi) => ({ nameEn: `Bulk ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, nameHi, categoryName: category.nameEn, subcategoryName: subcategory.nameEn, price: 100 });
    const rows = [row(''), row('Oil Filter'), row('ऑयल फ़िल्टर')];
    const res = await request(app).post('/api/products/bulk').set(auth(admin)).send({ rows, dryRun: true });
    expect(res.status).toBe(200);
    expect(res.body.results.map((r) => r.ok)).toEqual([false, false, true]);
    expect(res.body.results[0].errors[0]).toMatch(/Hindi letters/);
  });
});

describe('category and subcategory Hindi names follow the same rule', () => {
  it('rejects an English-only Hindi name on create and update, accepts Hindi letters', async () => {
    const admin = await createUser({ role: 'admin' });
    const bad = await request(app).post('/api/categories').set(auth(admin)).send({ nameEn: `Lubricants ${Date.now()}`, nameHi: 'Lubricants' });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toMatch(/Hindi letters/);
    const ok = await request(app).post('/api/categories').set(auth(admin)).send({ nameEn: `Lubricants ${Date.now()}`, nameHi: 'लुब्रिकेंट' });
    expect(ok.status).toBe(201);
    expect((await request(app).put(`/api/categories/${ok.body.id}`).set(auth(admin)).send({ nameHi: 'Oil' })).status).toBe(400);
    expect((await request(app).post(`/api/categories/${ok.body.id}/subcategories`).set(auth(admin)).send({ nameEn: 'Engine Oil', nameHi: 'Engine Oil' })).status).toBe(400);
    const sub = await request(app).post(`/api/categories/${ok.body.id}/subcategories`).set(auth(admin)).send({ nameEn: 'Engine Oil', nameHi: 'इंजन ऑयल' });
    expect(sub.status).toBe(201);
    expect((await request(app).put(`/api/categories/subcategories/${sub.body.id}`).set(auth(admin)).send({ nameHi: 'Engine' })).status).toBe(400);
  });
});
