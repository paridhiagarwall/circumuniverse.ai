import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct } from './helpers.js';
import { Order, OrderItem, Timeline } from '../models/index.js';

describe('SNE-TC-0545: Create order with zero items', () => {
  it('rejects an empty items array', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [] });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/no order items/i);
  });
});

describe('SNE-TC-0546/0547: Invalid quantity rejected', () => {
  it('rejects qty=0', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 0 }] });
    expect(res.status).toBe(400);
  });
  it('rejects a decimal qty', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 2.5 }] });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0550: Create order referencing nonexistent product', () => {
  it('returns 404 and creates no order', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: 'does-not-exist', qty: 1 }] });
    expect(res.status).toBe(404);
  });
});

describe('SNE-TC-0551: Create order for out-of-stock product', () => {
  it('returns 400', async () => {
    const user = await createUser();
    const product = await seedProduct({ inStock: false });
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/out of stock/i);
  });
});

describe('SNE-TC-0552: GST correctly applied when opted in', () => {
  it('computes 18% GST on subtotal', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({
        orderType: 'now',
        items: [{ type: 'product', productId: product.id, qty: 1 }],
        applyGst: true, gstNumber: '29ABCDE1234F1Z5'
      });
    expect(res.status).toBe(201);
    expect(res.body.gstAmount).toBeCloseTo(180, 5);
    expect(res.body.total).toBeCloseTo(1180, 5);
  });
});

describe('SNE-TC-0554/0555: paymentMethod advance/pay_now amounts', () => {
  it('pay_now sets advance = total and status Paid', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 500 });
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }], paymentMethod: 'pay_now' });
    expect(res.status).toBe(201);
    expect(res.body.advance).toBeCloseTo(500, 5);
    expect(res.body.paymentStatus).toBe('Paid');
  });

  it('advance sets 20% rounded', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1250 });
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }], paymentMethod: 'advance' });
    expect(res.status).toBe(201);
    expect(res.body.advance).toBe(250);
    expect(res.body.paymentStatus).toBe('Advance Paid');
  });
});

describe('SNE-TC-0557: Pure custom-item order enters Pending Quotation', () => {
  it('does not become a ₹0 Payment Due order', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom widget', qty: 2 }] });
    expect(res.status).toBe(201);
    expect(res.body.total).toBe(0);
    expect(res.body.paymentStatus).toBe('Pending Quotation');
  });
});

describe('SNE-TC-0559/0560: Pending-quotation order rejects payment at creation', () => {
  it('rejects pay_now', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'X', qty: 1 }], paymentMethod: 'pay_now' });
    expect(res.status).toBe(400);
  });
  it('rejects advance', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'X', qty: 1 }], paymentMethod: 'advance' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0561: Idempotency key reused by same user returns existing order', () => {
  it('does not create a duplicate order', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const key = 'idem-' + Date.now();
    const first = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }], idempotencyKey: key });
    const second = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }], idempotencyKey: key });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);

    const count = await Order.count({ where: { userId: user.id, idempotencyKey: key } });
    expect(count).toBe(1);
  });
});

describe('SNE-TC-0563: Shipping mobile revalidated server-side per country', () => {
  it('rejects an invalid shipping mobile even bypassing frontend validation', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({
        orderType: 'now',
        items: [{ type: 'product', productId: product.id, qty: 1 }],
        shippingAddress: { mobile: '123', country: 'IN' }
      });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0565: Order creation is atomic', () => {
  it('rolls back all rows when an item fails mid-transaction', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const before = await Order.count({ where: { userId: user.id } });

    // qty exceeding the upper bound fails isValidQty on the SECOND item, after the
    // first (valid) item would already have been accumulated into calculatedTotal —
    // verifies the whole request is rejected, not partially committed.
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({
        orderType: 'now',
        items: [
          { type: 'product', productId: product.id, qty: 1 },
          { type: 'product', productId: product.id, qty: -5 }
        ]
      });
    expect(res.status).toBe(400);

    const after = await Order.count({ where: { userId: user.id } });
    expect(after).toBe(before);
  });
});

describe('SNE-TC-0567: Regular user sees only their own orders', () => {
  it('does not leak other users orders', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const product = await seedProduct();
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userA.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    await request(app).post('/api/orders').set('Authorization', `Bearer ${userB.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    const res = await request(app).get('/api/orders').set('Authorization', `Bearer ${userA.token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(o => o.userId === userA.id)).toBe(true);
  });
});

describe('SNE-TC-0569: Non-owner, non-admin cannot view an order by id', () => {
  it('returns 403', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const product = await seedProduct();
    const created = await request(app).post('/api/orders').set('Authorization', `Bearer ${userA.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    const res = await request(app).get(`/api/orders/${created.body.id}`).set('Authorization', `Bearer ${userB.token}`);
    expect(res.status).toBe(403);
  });
});
