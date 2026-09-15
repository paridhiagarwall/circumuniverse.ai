import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { app, createUser, seedProduct, seedCategory, getLastOtp } from './helpers.js';
import { Product } from '../models/index.js';

// ── Product price validation ────────────────────────────────────────────
// Regression tests for two bugs found in a full-stack coverage audit:
// createProduct's `!price` check let negative prices through (it only
// caught the falsy `0`/`''`/`undefined` cases), and updateProduct's
// `price || product.price` silently kept the old price whenever a caller
// tried to set it to exactly 0, instead of rejecting the request.

describe('SNE-TC-0900: createProduct rejects a negative price', () => {
  it('returns 400, does not create the product', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const res = await request(app).post('/api/products').set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'Bad Price', nameHi: 'खराब कीमत', categoryId: category.id, subcategoryId: subcategory.id, price: -50 });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0901: createProduct rejects price=0', () => {
  it('returns 400 (0 is not a valid price, and must not be silently treated as "missing" either)', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const res = await request(app).post('/api/products').set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'Zero Price', nameHi: 'शून्य कीमत', categoryId: category.id, subcategoryId: subcategory.id, price: 0 });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0902: createProduct accepts a valid positive price', () => {
  it('returns 201 with the price stored', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const res = await request(app).post('/api/products').set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'Good Price', nameHi: 'सही कीमत', categoryId: category.id, subcategoryId: subcategory.id, price: 250 });
    expect(res.status).toBe(201);
    expect(Number(res.body.price)).toBe(250);
  });
});

describe('SNE-TC-0903: updateProduct rejects a negative price', () => {
  it('returns 400, leaves the stored price unchanged', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    const res = await request(app).put(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ price: -10 });
    expect(res.status).toBe(400);
    const reloaded = await Product.findByPk(product.id);
    expect(Number(reloaded.price)).toBe(500);
  });
});

describe('SNE-TC-0904: updateProduct rejects price=0 instead of silently keeping the old price', () => {
  it('returns 400, not a 200 that quietly ignores the change', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    const res = await request(app).put(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ price: 0 });
    expect(res.status).toBe(400);
    const reloaded = await Product.findByPk(product.id);
    expect(Number(reloaded.price)).toBe(500);
  });
});

describe('SNE-TC-0905: updateProduct with a valid new price actually updates it', () => {
  it('persists the new price', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    const res = await request(app).put(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ price: 750 });
    expect(res.status).toBe(200);
    const reloaded = await Product.findByPk(product.id);
    expect(Number(reloaded.price)).toBe(750);
  });
});

// ── Cart type / orderType validation ────────────────────────────────────
// Regression tests for a third audit bug: addToCart never validated `type`
// or `orderType` against their known-good values, so any string persisted.

describe('SNE-TC-0906: addToCart rejects an invalid type', () => {
  it('returns 400 for type="garbage"', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ type: 'garbage', nameEn: 'X', price: 10, qty: 1, orderType: 'now' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0907: addToCart rejects a missing type', () => {
  it('returns 400 when type is omitted entirely', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ nameEn: 'X', price: 10, qty: 1, orderType: 'now' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0908: addToCart no longer enforces orderType as a strict now/later enum', () => {
  it('accepts any non-empty orderType string — the cart is combined now, order type is chosen at checkout, not per item', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'someday' });
    expect(res.status).toBe(201);
  });

  it('still rejects an empty orderType (the NOT NULL column still requires something)', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: '' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0909: addToCart rejects a missing orderType', () => {
  it('returns 400 when orderType is omitted entirely', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1 });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0910: addToCart accepts a valid custom item scheduled for later', () => {
  it('returns 201 for type=custom, orderType=later', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ type: 'custom', nameEn: 'Special part', price: 300, qty: 1, orderType: 'later' });
    expect(res.status).toBe(201);
    expect(res.body.orderType).toBe('later');
  });
});

// ── Cart quantity boundary ──────────────────────────────────────────────

describe('SNE-TC-0911: addToCart accepts qty at exactly the MAX_QTY boundary', () => {
  it('returns 201 for qty=100000', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 100000, orderType: 'now' });
    expect(res.status).toBe(201);
  });
});

describe('SNE-TC-0912: addToCart rejects qty one over the MAX_QTY boundary', () => {
  it('returns 400 for qty=100001', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 100001, orderType: 'now' });
    expect(res.status).toBe(400);
  });
});

// ── Auth edge cases ──────────────────────────────────────────────────────

describe('SNE-TC-0913: verifyEmail rejects a request with no otp field', () => {
  it('returns 400, not a 500 from reading an undefined field', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`)
      .send({});
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0914: verifyEmail is idempotent for an already-verified user', () => {
  it('succeeds on a second call with the correct OTP', async () => {
    const user = await createUser();
    const otp = getLastOtp(user.email);
    const first = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp });
    const second = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });
});

// ── Quotation amount validation ──────────────────────────────────────────

describe('SNE-TC-0915: createQuotation rejects non-numeric or non-positive quotedAmount', () => {
  it('rejects a string, null, zero and a negative number', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    // No paymentMethod: an all-custom/unpriced order must stay in
    // "Pending Quotation" — pay_now/advance are rejected until priced.
    const orderRes = await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom part', qty: 1 }] });
    expect(orderRes.status).toBe(201);
    const orderItemId = orderRes.body.items[0].id;

    for (const bad of ['abc', null, 0, -5]) {
      const res = await request(app)
        .post(`/api/orders/${orderRes.body.id}/items/${orderItemId}/quotations`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ quotedAmount: bad });
      expect(res.status, `quotedAmount=${bad}`).toBe(400);
    }
  });
});

// ── Schema/model drift guard ──────────────────────────────────────────────
// backend/schema.sql (used to bootstrap a fresh DB, e.g. a new Render/Supabase
// instance) is hand-maintained separately from the Sequelize model
// definitions actually used day-to-day. PR #60 fixed exactly this kind of
// drift (schema.sql was missing Product.minOrder). This is a lightweight
// static guard against the same class of bug recurring, unrelated to the
// live test DB (which is created via Sequelize sync, not schema.sql).

describe('SNE-TC-0916: schema.sql defines every column the Product model declares', () => {
  it('does not drift from Product model attributes', () => {
    const schemaSql = readFileSync(new URL('../schema.sql', import.meta.url), 'utf-8');
    const productTableMatch = schemaSql.match(/CREATE TABLE\s+"Product"\s*\(([\s\S]*?)\);/i);
    expect(productTableMatch, 'schema.sql should define a Product table').toBeTruthy();
    const tableBody = productTableMatch[1];

    const modelColumns = Object.keys(Product.getAttributes());
    const missing = modelColumns.filter((col) => !new RegExp(`"${col}"`, 'i').test(tableBody));
    expect(missing, `columns present on the Product model but missing from schema.sql: ${missing.join(', ')}`).toEqual([]);
  });
});
