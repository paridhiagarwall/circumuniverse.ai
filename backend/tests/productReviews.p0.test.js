import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order } from '../models/index.js';

const buyAndDeliver = async (user, product) => {
  const placed = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
  await Order.update({ status: 'Delivered' }, { where: { id: placed.body.id } });
  return placed.body;
};

describe('SNE-TC-1420: product reviews (#102)', () => {
  it('blocks a review without a delivered purchase', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await authed(user.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 5 });
    expect(res.status).toBe(403);

    const summary = await authed(user.token)(request(app).get(`/api/products/${product.id}/reviews`));
    expect(summary.body.canReview).toBe(false);
  });

  it('a not-yet-delivered order does not unlock reviewing', async () => {
    const user = await createUser();
    const product = await seedProduct();
    await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    const res = await authed(user.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 4 });
    expect(res.status).toBe(403);
  });

  it('lets a verified buyer review, update (not duplicate), and see the average', async () => {
    const a = await createUser();
    const b = await createUser();
    const product = await seedProduct();
    await buyAndDeliver(a, product);
    await buyAndDeliver(b, product);

    const first = await authed(a.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 5, comment: 'Great' });
    expect(first.status).toBe(201);
    const edit = await authed(a.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 3, comment: 'Ok' });
    expect(edit.status).toBe(200);
    await authed(b.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 4 });

    const summary = await authed(a.token)(request(app).get(`/api/products/${product.id}/reviews`));
    expect(summary.body.count).toBe(2);
    expect(summary.body.average).toBe(3.5);
    expect(summary.body.canReview).toBe(true);
    expect(summary.body.myReview).toEqual({ rating: 3, comment: 'Ok' });
  });

  it('shows only a first name, never email or full name', async () => {
    const user = await createUser();
    const product = await seedProduct();
    await buyAndDeliver(user, product);
    await authed(user.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 5 });
    const res = await authed(user.token)(request(app).get(`/api/products/${product.id}/reviews`));
    expect(res.body.reviews[0].author).toBe('Test');
    expect(JSON.stringify(res.body)).not.toContain('@');
  });

  it('rejects an out-of-range or fractional rating, and lets the author delete', async () => {
    const user = await createUser();
    const product = await seedProduct();
    await buyAndDeliver(user, product);
    for (const rating of [0, 6, 2.5, 'x']) {
      const res = await authed(user.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating });
      expect(res.status).toBe(400);
    }
    await authed(user.token)(request(app).put(`/api/products/${product.id}/reviews`)).send({ rating: 5 });
    await authed(user.token)(request(app).delete(`/api/products/${product.id}/reviews`));
    const res = await authed(user.token)(request(app).get(`/api/products/${product.id}/reviews`));
    expect(res.body.count).toBe(0);
  });
});
