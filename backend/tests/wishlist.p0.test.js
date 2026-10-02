import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Product } from '../models/index.js';

describe('SNE-TC-1410: wishlist (#101)', () => {
  it('requires login', async () => {
    expect((await request(app).get('/api/wishlist')).status).toBe(401);
  });

  it('saves a product idempotently, lists it, and removes it', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const a = await authed(user.token)(request(app).post('/api/wishlist')).send({ productId: product.id });
    const b = await authed(user.token)(request(app).post('/api/wishlist')).send({ productId: product.id });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);

    const list = await authed(user.token)(request(app).get('/api/wishlist'));
    expect(list.body).toHaveLength(1);
    expect(list.body[0].product.id).toBe(product.id);

    await authed(user.token)(request(app).delete(`/api/wishlist/${product.id}`));
    const after = await authed(user.token)(request(app).get('/api/wishlist'));
    expect(after.body).toHaveLength(0);
  });

  it("never shows another user's wishlist", async () => {
    const a = await createUser();
    const b = await createUser();
    const product = await seedProduct();
    await authed(a.token)(request(app).post('/api/wishlist')).send({ productId: product.id });
    const list = await authed(b.token)(request(app).get('/api/wishlist'));
    expect(list.body).toHaveLength(0);
  });

  it('rejects an unknown product and hides a product deleted after saving', async () => {
    const user = await createUser();
    const bad = await authed(user.token)(request(app).post('/api/wishlist')).send({ productId: 'nope' });
    expect(bad.status).toBe(404);

    const product = await seedProduct();
    await authed(user.token)(request(app).post('/api/wishlist')).send({ productId: product.id });
    await Product.update({ deletedAt: new Date() }, { where: { id: product.id } });
    const list = await authed(user.token)(request(app).get('/api/wishlist'));
    expect(list.body).toHaveLength(0);
  });
});
