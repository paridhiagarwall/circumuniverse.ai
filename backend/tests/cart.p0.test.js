import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct } from './helpers.js';

describe('SNE-TC-0607: addToCart rejects invalid quantity', () => {
  it('rejects qty=0', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 0, orderType: 'now' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0608: addToCart rejects out-of-stock product', () => {
  it('returns 400', async () => {
    const user = await createUser();
    const product = await seedProduct({ inStock: false });
    const res = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'now' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0609: Adding same product+orderType merges quantity', () => {
  it('increments qty on the existing row instead of duplicating', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const first = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 2, orderType: 'now' });
    const second = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 3, orderType: 'now' });

    expect(second.body.id).toBe(first.body.id);
    expect(second.body.qty).toBe(5);

    const cart = await request(app).get('/api/cart').set('Authorization', `Bearer ${user.token}`);
    expect(cart.body.filter(i => i.productId === product.id).length).toBe(1);
  });
});

describe('SNE-TC-0612: updateCartItem rejects invalid quantity', () => {
  it('rejects qty=0 on update', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const item = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'now' });
    const res = await request(app).put(`/api/cart/${item.body.id}`).set('Authorization', `Bearer ${user.token}`)
      .send({ qty: 0 });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0613: updateCartItem scoped to the requesting user', () => {
  it('returns 404 for another users item, not a leak', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const product = await seedProduct();
    const item = await request(app).post('/api/cart').set('Authorization', `Bearer ${userA.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'now' });

    const res = await request(app).put(`/api/cart/${item.body.id}`).set('Authorization', `Bearer ${userB.token}`)
      .send({ qty: 5 });
    expect(res.status).toBe(404);
  });
});

describe('SNE-TC-0615: removeCartItem scoped to the requesting user', () => {
  it('does not allow deleting another users item', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const product = await seedProduct();
    const item = await request(app).post('/api/cart').set('Authorization', `Bearer ${userA.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'now' });

    const res = await request(app).delete(`/api/cart/${item.body.id}`).set('Authorization', `Bearer ${userB.token}`);
    expect(res.status).toBe(404);

    const stillThere = await request(app).get('/api/cart').set('Authorization', `Bearer ${userA.token}`);
    expect(stillThere.body.some(i => i.id === item.body.id)).toBe(true);
  });
});

describe('a service listing in the cart', () => {
  it('surfaces productType and can be added despite having no stock row', async () => {
    const user = await createUser();
    const service = await seedProduct({ type: 'service' });
    const add = await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: service.id, type: 'product', qty: 1, orderType: 'now' });
    expect(add.status).toBe(201);

    const cart = await request(app).get('/api/cart').set('Authorization', `Bearer ${user.token}`);
    const line = cart.body.find(i => i.productId === service.id);
    expect(line.productType).toBe('service');
  });

  it('defaults productType to product for an ordinary listing', async () => {
    const user = await createUser();
    const product = await seedProduct();
    await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'now' });
    const cart = await request(app).get('/api/cart').set('Authorization', `Bearer ${user.token}`);
    expect(cart.body.find(i => i.productId === product.id).productType).toBe('product');
  });
});

describe('SNE-TC-0618: All cart endpoints require authentication', () => {
  it('rejects GET/POST/PUT/DELETE with no token', async () => {
    const get = await request(app).get('/api/cart');
    const post = await request(app).post('/api/cart').send({ qty: 1 });
    const put = await request(app).put('/api/cart/some-id').send({ qty: 1 });
    const del = await request(app).delete('/api/cart/some-id');
    expect(get.status).toBe(401);
    expect(post.status).toBe(401);
    expect(put.status).toBe(401);
    expect(del.status).toBe(401);
  });
});
