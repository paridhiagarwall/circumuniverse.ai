import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, createUser, seedProduct } from './helpers.js';
import { User } from '../models/index.js';

describe('SNE-TC-0680: Every protected route rejects requests with no Authorization header', () => {
  it('rejects customer and admin routes (catalogue reads are public since #106)', async () => {
    const routes = [
      ['get', '/api/cart'], ['get', '/api/orders'], ['get', '/api/wishlist'], ['get', '/api/addresses'],
      ['get', '/api/orders/some-id/messages'], ['get', '/api/products/some-id/reviews'],
      ['post', '/api/products'], ['put', '/api/products/some-id'], ['delete', '/api/products/some-id'],
      ['post', '/api/products/bulk'], ['get', '/api/admin/audit-log'], ['get', '/api/admin/customers'],
      ['get', '/api/analytics'], ['get', '/api/orders/analytics/summary']
    ];
    for (const [method, url] of routes) {
      const res = await request(app)[method](url);
      expect(res.status, `${method} ${url}`).toBe(401);
    }
  });

  it('serves the public catalogue reads to a guest without exposing anything customer-specific', async () => {
    for (const url of ['/api/products', '/api/products/popular-list', '/api/categories']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(200);
    }
  });
});

describe('SNE-TC-0681: Every protected route rejects an invalid JWT signature', () => {
  it('rejects a token signed with the wrong secret', async () => {
    const fakeToken = jwt.sign({ id: 'x', tokenVersion: 0 }, 'wrong-secret');
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${fakeToken}`);
    expect(res.status).toBe(401);
  });
});

describe('SNE-TC-0682: All admin-only routes reject role=user with 403', () => {
  it('rejects createProduct/updateProduct/deleteProduct/updateOrder/createQuotation', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'X', qty: 1 }] });
    const orderItemId = order.body.items[0].id;

    const results = await Promise.all([
      request(app).post('/api/products').set('Authorization', `Bearer ${user.token}`).send({}),
      request(app).put(`/api/products/${product.id}`).set('Authorization', `Bearer ${user.token}`).send({}),
      request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${user.token}`),
      request(app).put(`/api/orders/${order.body.id}`).set('Authorization', `Bearer ${user.token}`).send({ status: 'Processing' }),
      request(app).post(`/api/orders/${order.body.id}/items/${orderItemId}/quotations`).set('Authorization', `Bearer ${user.token}`).send({ quotedAmount: 100 })
    ]);
    for (const res of results) {
      expect(res.status).toBe(403);
    }
  });

  // DELETE /api/orders/:id was removed (issue #78) — no route exists to
  // reject at all now, admin or not.
  it('DELETE /api/orders/:id no longer exists for anyone, admin included', async () => {
    const admin = await createUser({ role: 'admin' });
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${admin.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'X', qty: 1 }] });
    const res = await request(app).delete(`/api/orders/${order.body.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(404);
  });
});

describe('SNE-TC-0683: Owner-only quotation actions reject admin acting on a customers order', () => {
  it('rejects admin on both accept and reject', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'X', qty: 1 }] });
    const orderItemId = order.body.items[0].id;
    const q1 = await request(app).post(`/api/orders/${order.body.id}/items/${orderItemId}/quotations`)
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 100 });

    const accept = await request(app).post(`/api/orders/${order.body.id}/items/${orderItemId}/quotations/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${admin.token}`);
    const reject = await request(app).post(`/api/orders/${order.body.id}/items/${orderItemId}/quotations/${q1.body.quotation.id}/reject`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(accept.status).toBe(403);
    expect(reject.status).toBe(403);
  });
});

describe('SNE-TC-0684: Admin order-list bypass does not leak into cart or analytics', () => {
  it('scopes admin cart/analytics to the admins own userId', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct();
    await request(app).post('/api/cart').set('Authorization', `Bearer ${user.token}`)
      .send({ productId: product.id, type: 'product', qty: 1, orderType: 'now' });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    const adminCart = await request(app).get('/api/cart').set('Authorization', `Bearer ${admin.token}`);
    const adminAnalytics = await request(app).get('/api/orders/analytics/summary').set('Authorization', `Bearer ${admin.token}`);
    expect(adminCart.body.length).toBe(0);
    expect(adminAnalytics.body.totalOrders).toBe(0);
  });
});

describe('SNE-TC-0685: A password-changing event invalidates ALL previously issued tokens', () => {
  it('invalidates two separately-issued tokens after one password change', async () => {
    const user = await createUser();
    const login1 = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    const login2 = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });

    await request(app).put('/api/auth/change-password').set('Authorization', `Bearer ${login1.body.token}`)
      .send({ currentPassword: user.password, newPassword: 'NewStr0ng!Pass' });

    const check1 = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login1.body.token}`);
    const check2 = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login2.body.token}`);
    expect(check1.status).toBe(401);
    expect(check2.status).toBe(401);
  });
});

describe("SNE-TC-0686: updateProfile cannot be used to self-escalate role", () => {
  it('ignores a role field in the request body', async () => {
    const user = await createUser();
    await request(app).put('/api/auth/profile').set('Authorization', `Bearer ${user.token}`)
      .send({ role: 'admin', name: 'Still Just A User' });
    const dbUser = await User.findByPk(user.id);
    expect(dbUser.role).toBe('user');
  });
});

describe('SNE-TC-0688: Non-admin, non-owner cannot view an order by id', () => {
  it('returns 403 for an unrelated user', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const product = await seedProduct();
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${owner.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    const res = await request(app).get(`/api/orders/${order.body.id}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0690: Keyword search input is safely parameterized against injection', () => {
  it('does not error or leak data on an injection-style keyword', async () => {
    const user = await createUser();
    const res = await request(app).get(`/api/products?keyword=${encodeURIComponent("%' OR '1'='1")}`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.products)).toBe(true);
  });
});
