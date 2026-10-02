import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, seedCategory } from './helpers.js';

describe('SNE-TC-0630: Popular product ranks by distinct-user count, not order count', () => {
  it('picks the product ordered by more distinct users over one ordered more times by one user', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const userC = await createUser();
    const productHighFrequency = await seedProduct(); // ordered 5x by 1 user
    const productWideReach = await seedProduct(); // ordered by 2 distinct users

    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/orders').set('Authorization', `Bearer ${userA.token}`)
        .send({ orderType: 'now', items: [{ type: 'product', productId: productHighFrequency.id, qty: 1 }] });
    }
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userB.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: productWideReach.id, qty: 1 }] });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userC.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: productWideReach.id, qty: 1 }] });

    const res = await request(app).get('/api/products/popular').set('Authorization', `Bearer ${userA.token}`);
    expect(res.status).toBe(200);
    expect(res.body.product.id).toBe(productWideReach.id);
    expect(res.body.product.uniqueUserCount).toBe(2);
  });
});

describe('SNE-TC-0633: Popular product excludes Cancelled/Failed orders', () => {
  it('does not rank a product whose only orders are Cancelled', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct();
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    await request(app).put(`/api/orders/${order.body.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'Cancelled' });

    const res = await request(app).get('/api/products/popular').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    if (res.body.product) {
      expect(res.body.product.id).not.toBe(product.id);
    }
  });
});

describe('SNE-TC-0636: /popular route resolves before /:id route', () => {
  it('routes GET /api/products/popular to the popular-product handler, not getProductById', async () => {
    const user = await createUser();
    const res = await request(app).get('/api/products/popular').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(res.status).not.toBe(404);
    expect('product' in res.body).toBe(true);
  });
});

describe('SNE-TC-0637: createProduct rejects missing required fields', () => {
  it('rejects a product with no price', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const res = await request(app).post('/api/products').set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'X', nameHi: 'Y', categoryId: category.id, subcategoryId: subcategory.id });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0639: Non-admin cannot create, update, or delete a product', () => {
  it('rejects all three mutations with 403', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const create = await request(app).post('/api/products').set('Authorization', `Bearer ${user.token}`).send({});
    const update = await request(app).put(`/api/products/${product.id}`).set('Authorization', `Bearer ${user.token}`).send({});
    const del = await request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${user.token}`);
    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
    expect(del.status).toBe(403);
  });
});

describe('SNE-TC-0642: Category reads are public (#106), writes still require authentication', () => {
  it('lets a guest read, but rejects unauthenticated create/update/delete', async () => {
    const list = await request(app).get('/api/categories');
    expect(list.status).toBe(200);
    const byId = await request(app).get('/api/categories/some-id');
    expect(byId.status).toBe(404);

    expect((await request(app).post('/api/categories').send({ nameEn: 'x', nameHi: 'x' })).status).toBe(401);
    expect((await request(app).put('/api/categories/some-id').send({ nameEn: 'x' })).status).toBe(401);
    expect((await request(app).delete('/api/categories/some-id')).status).toBe(401);
  });
});

describe('SNE-TC-0950: Non-admin cannot create, update, or delete a category or subcategory', () => {
  it('rejects all six mutations with 403', async () => {
    const user = await createUser();
    const { category, subcategory } = await seedCategory();
    const createCat = await request(app).post('/api/categories').set('Authorization', `Bearer ${user.token}`).send({});
    const updateCat = await request(app).put(`/api/categories/${category.id}`).set('Authorization', `Bearer ${user.token}`).send({});
    const delCat = await request(app).delete(`/api/categories/${category.id}`).set('Authorization', `Bearer ${user.token}`);
    const createSub = await request(app).post(`/api/categories/${category.id}/subcategories`).set('Authorization', `Bearer ${user.token}`).send({});
    const updateSub = await request(app).put(`/api/categories/subcategories/${subcategory.id}`).set('Authorization', `Bearer ${user.token}`).send({});
    const delSub = await request(app).delete(`/api/categories/subcategories/${subcategory.id}`).set('Authorization', `Bearer ${user.token}`);
    expect(createCat.status).toBe(403);
    expect(updateCat.status).toBe(403);
    expect(delCat.status).toBe(403);
    expect(createSub.status).toBe(403);
    expect(updateSub.status).toBe(403);
    expect(delSub.status).toBe(403);
  });
});

describe('SNE-TC-0951: createCategory rejects missing required fields', () => {
  it('rejects a category with no nameHi', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await request(app).post('/api/categories').set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'Bearings' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0952: Admin can create, update, and delete a category with no children', () => {
  it('runs the full lifecycle', async () => {
    const admin = await createUser({ role: 'admin' });
    const create = await request(app).post('/api/categories').set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'Bearings', nameHi: 'बेयरिंग' });
    expect(create.status).toBe(201);
    expect(create.body.slug).toBe('bearings');

    const update = await request(app).put(`/api/categories/${create.body.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ nameEn: 'Ball Bearings' });
    expect(update.status).toBe(200);
    expect(update.body.slug).toBe('ball-bearings');

    const del = await request(app).delete(`/api/categories/${create.body.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(del.status).toBe(200);
  });
});

describe('SNE-TC-0953: Cannot delete a category that still has subcategories', () => {
  it('rejects with 400', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category } = await seedCategory();
    const res = await request(app).delete(`/api/categories/${category.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0954: Cannot delete a subcategory that still has products', () => {
  it('rejects with 400', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct();
    const res = await request(app).delete(`/api/categories/subcategories/${product.subcategoryId}`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0955: Deleting a product soft-deletes it, not a hard destroy', () => {
  it('excludes it from the catalogue listing and direct fetch, but the row still exists', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct();

    const del = await request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(del.status).toBe(200);

    const listRes = await request(app).get('/api/products?pageSize=1000').set('Authorization', `Bearer ${admin.token}`);
    expect(listRes.body.products.find(p => p.id === product.id)).toBeUndefined();

    const getRes = await request(app).get(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(getRes.status).toBe(404);

    // The row itself still exists (soft-delete, not destroy) — OrderItem rows
    // that reference this productId stay resolvable, unlike a hard delete.
    const { Product } = await import('../models/index.js');
    const raw = await Product.findByPk(product.id);
    expect(raw).not.toBeNull();
    expect(raw.deletedAt).not.toBeNull();
  });
});

describe('SNE-TC-0956: A deleted product cannot be added to cart or ordered', () => {
  it('rejects both with the same "not available" errors as an out-of-stock product', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct();
    await request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`);

    const cartRes = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ type: 'product', productId: product.id, qty: 1, orderType: 'now' });
    expect(cartRes.status).toBe(400);

    const orderRes = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    expect(orderRes.status).toBe(404);
  });
});

describe('SNE-TC-0957: A deleted product cannot rank as a popular product', () => {
  it('drops out of both the single popular-product and popular-list endpoints once deleted', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct();
    await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    await request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`);

    const singleRes = await request(app).get('/api/products/popular').set('Authorization', `Bearer ${user.token}`);
    expect(singleRes.status).toBe(200);
    if (singleRes.body.product) {
      expect(singleRes.body.product.id).not.toBe(product.id);
    }

    const listRes = await request(app).get('/api/products/popular-list').set('Authorization', `Bearer ${user.token}`);
    expect(listRes.body.products.find(p => p.id === product.id)).toBeUndefined();
  });
});

describe('SNE-TC-0958: A subcategory becomes deletable once its only product is soft-deleted', () => {
  it('was blocked while the product was active, then succeeds after deletion', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct();

    const blockedDel = await request(app).delete(`/api/categories/subcategories/${product.subcategoryId}`).set('Authorization', `Bearer ${admin.token}`);
    expect(blockedDel.status).toBe(400);

    await request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`);

    const del = await request(app).delete(`/api/categories/subcategories/${product.subcategoryId}`).set('Authorization', `Bearer ${admin.token}`);
    expect(del.status).toBe(200);
  });
});

describe('SNE-TC-0648: Analytics scoped strictly to the requesting user', () => {
  it('never includes another users orders in totals', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const product = await seedProduct({ price: 1000 });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userA.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userB.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userB.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    const res = await request(app).get('/api/orders/analytics/summary').set('Authorization', `Bearer ${userA.token}`);
    expect(res.status).toBe(200);
    expect(res.body.totalOrders).toBe(1);
  });
});

describe('SNE-TC-0941: Analytics counts business (GST-applied) orders', () => {
  it('businessOrders counts only orders with a gstNumber set', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }], applyGst: true, gstNumber: '27AAPFU0939F1ZV' });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    const res = await request(app).get('/api/orders/analytics/summary').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(res.body.totalOrders).toBe(2);
    expect(res.body.businessOrders).toBe(1);
  });
});
