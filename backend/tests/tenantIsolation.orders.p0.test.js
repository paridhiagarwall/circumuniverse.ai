import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed } from './helpers.js';
import { Category, Subcategory, Product, Order, OrderItem, Timeline, CartItem, WishlistItem, SavedAddress, Review, OrderMessage, Quotation, ProductStock, StockMovement } from '../models/index.js';

let A; let B; let adminA; let adminB; let custA; let custA2; let custB; let pA; let pB; let orderA; let orderB; let customOrderB; let customItemB;

const seed = async (tenant, tag) => {
  const s = `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cat = await Category.create({ slug: `c-${s}`, nameEn: `C ${tag}`, nameHi: 'श्रेणी', tenantId: tenant.id });
  const sub = await Subcategory.create({ slug: `s-${s}`, nameEn: `S ${tag}`, nameHi: 'उप', categoryId: cat.id, tenantId: tenant.id });
  return Product.create({ slug: `p-${s}`, nameEn: `Item ${tag}`, nameHi: 'वस्तु', price: 100, categoryId: cat.id, subcategoryId: sub.id, tenantId: tenant.id });
};
const call = (method, t, url, body) => authed(t.token)(request(app)[method](url)).send(body);
const place = (t, items, extra = {}) => call('post', t, '/api/orders', { orderType: 'now', items, ...extra });

beforeAll(async () => {
  A = await createTenant({ name: 'Alpha' }); B = await createTenant({ name: 'Beta' });
  adminA = await createUserIn(A.id, { role: 'admin' }); adminB = await createUserIn(B.id, { role: 'admin' });
  custA = await createUserIn(A.id); custA2 = await createUserIn(A.id); custB = await createUserIn(B.id);
  pA = await seed(A, 'Alpha'); pB = await seed(B, 'Beta');
  orderA = (await place(custA, [{ type: 'product', productId: pA.id, qty: 1 }])).body;
  orderB = (await place(custB, [{ type: 'product', productId: pB.id, qty: 2 }])).body;
  const custom = await call('post', custB, '/api/orders', { orderType: 'later', items: [{ type: 'custom', nameEn: 'Special bracket', qty: 3 }] });
  customOrderB = custom.body; customItemB = customOrderB.items[0];
});

describe('tenant isolation: placing orders', () => {
  it('orders belong to the buyer workspace, with every child row stamped', async () => {
    expect(orderA.tenantId).toBe(A.id);
    expect((await Order.findByPk(orderB.id)).tenantId).toBe(B.id);
    const items = await OrderItem.findAll({ where: { orderId: orderB.id } });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.tenantId === B.id)).toBe(true);
    const tl = await Timeline.findAll({ where: { orderId: orderB.id } });
    expect(tl.length).toBeGreaterThan(0);
    expect(tl.every((t) => t.tenantId === B.id)).toBe(true);
  });

  it("a customer cannot order another workspace's product (guessed id)", async () => {
    const res = await place(custA, [{ type: 'product', productId: pB.id, qty: 1 }]);
    expect(res.status).toBe(404);
    expect(await Order.count({ where: { userId: custA.id, tenantId: A.id } })).toBe(1);
  });

  it('a body-supplied tenantId is ignored', async () => {
    const res = await place(custA, [{ type: 'product', productId: pA.id, qty: 1 }], { tenantId: B.id });
    expect(res.status).toBe(201);
    expect(res.body.tenantId).toBe(A.id);
  });

  it("stock movements stay in the product's workspace", async () => {
    await ProductStock.create({ productId: pA.id, quantity: 5, tenantId: A.id });
    const res = await place(custA, [{ type: 'product', productId: pA.id, qty: 2 }]);
    expect(res.status).toBe(201);
    const moves = await StockMovement.findAll({ where: { productId: pA.id, orderId: res.body.id } });
    expect(moves.length).toBe(1);
    expect(moves[0].tenantId).toBe(A.id);
  });
});

describe('tenant isolation: reading and acting on orders', () => {
  it("another workspace's order is 404 for customers and for admins", async () => {
    expect((await call('get', custA, `/api/orders/${orderB.id}`)).status).toBe(404);
    expect((await call('get', adminA, `/api/orders/${orderB.id}`)).status).toBe(404);
    expect((await call('get', adminB, `/api/orders/${orderB.id}`)).status).toBe(200);
  });

  it('admin and customer order lists contain only their workspace', async () => {
    const a = await call('get', adminA, '/api/orders');
    expect(a.body.map((o) => o.id)).toContain(orderA.id);
    expect(a.body.map((o) => o.id)).not.toContain(orderB.id);
    const search = await call('get', adminA, `/api/orders?search=${custB.id}`);
    expect(search.body.map((o) => o.id)).not.toContain(orderB.id);
  });

  it("A's admin cannot change B's order status, refund it, or bulk update it", async () => {
    expect((await call('put', adminA, `/api/orders/${orderB.id}`, { status: 'Processing' })).status).toBe(404);
    expect((await call('post', adminA, `/api/orders/${orderB.id}/refund`, {})).status).toBe(404);
    const bulk = await call('put', adminA, '/api/orders/bulk/status', { orderIds: [orderB.id], status: 'Processing' });
    expect(bulk.body.updated || 0).toBe(0);
    expect((await Order.findByPk(orderB.id)).status).toBe(orderB.status);
  });

  it("customers of another workspace cannot pay, cancel, edit or reschedule an order they can't see", async () => {
    for (const [m, url, body] of [
      ['post', `/api/orders/${orderB.id}/pay`, { paymentMethod: 'pay_now' }],
      ['post', `/api/orders/${orderB.id}/cancel`, {}],
      ['put', `/api/orders/${orderB.id}/edit`, { items: [{ orderItemId: 'x', qty: 1 }] }],
      ['put', `/api/orders/${orderB.id}/reschedule`, { deliveryDate: '2030-01-01' }],
      ['post', `/api/orders/${orderB.id}/razorpay/create`, { paymentMethod: 'pay_now' }],
    ]) {
      const res = await call(m, custA, url, body);
      expect({ url, status: res.status, ok: [403, 404].includes(res.status) }).toEqual({ url, status: res.status, ok: true });
    }
    expect((await Order.findByPk(orderB.id)).status).toBe(orderB.status);
  });

  it('analytics and charges preview use only the own workspace', async () => {
    const a = await call('get', custA, '/api/orders/analytics/summary');
    const b = await call('get', custB, '/api/orders/analytics/summary');
    expect(a.status).toBe(200);
    expect(b.body.totalOrders).toBeGreaterThanOrEqual(2);
    expect(a.body.totalOrders).toBeLessThan(b.body.totalOrders + 5);
    expect((await call('get', custA, '/api/orders/charges-preview?subtotal=500')).status).toBe(200);
  });
});

describe('tenant isolation: invoices, messages, quotations', () => {
  it("another workspace's invoice, credit note and PDF are 404", async () => {
    for (const path of ['invoice', 'credit-note', 'invoice.pdf']) {
      expect((await call('get', adminA, `/api/orders/${orderB.id}/${path}`)).status).toBe(404);
    }
  });

  it("order messages cannot be read or posted across workspaces", async () => {
    await OrderMessage.create({ orderId: orderB.id, senderId: custB.id, senderRole: 'customer', body: 'secret', tenantId: B.id });
    expect((await call('get', adminA, `/api/orders/${orderB.id}/messages`)).status).toBe(404);
    expect((await call('post', adminA, `/api/orders/${orderB.id}/messages`, { body: 'hi' })).status).toBe(404);
    const unanswered = await call('get', adminA, '/api/admin/support/unanswered');
    expect(JSON.stringify(unanswered.body)).not.toContain(orderB.id);
  });

  it("quotations on another workspace's custom item cannot be listed or created", async () => {
    const base = `/api/orders/${customOrderB.id}/items/${customItemB.id}/quotations`;
    expect((await call('get', adminA, base)).status).toBe(404);
    expect((await call('post', adminA, base, { quotedAmount: 10 })).status).toBe(404);
    const own = await call('post', adminB, base, { quotedAmount: 250, adminNote: 'ok' });
    expect(own.status).toBe(201);
    expect((await Quotation.findOne({ where: { orderItemId: customItemB.id } })).tenantId).toBe(B.id);
    const aging = await call('get', adminA, '/api/admin/quotations/aging');
    expect(JSON.stringify(aging.body)).not.toContain(customItemB.id);
  });
});

describe('tenant isolation: cart, wishlist, addresses, reviews, attachments', () => {
  it("a cart cannot hold another workspace's product", async () => {
    const res = await call('post', custA, '/api/cart', { productId: pB.id, type: 'product', qty: 1, orderType: 'now' });
    expect([400, 404]).toContain(res.status);
    expect(await CartItem.count({ where: { userId: custA.id } })).toBe(0);
    const ok = await call('post', custA, '/api/cart', { productId: pA.id, type: 'product', qty: 1, orderType: 'now' });
    expect(ok.status).toBe(201);
    expect((await CartItem.findOne({ where: { userId: custA.id } })).tenantId).toBe(A.id);
  });

  it("a wishlist cannot hold another workspace's product", async () => {
    const res = await call('post', custA, '/api/wishlist', { productId: pB.id });
    expect([400, 404]).toContain(res.status);
    expect(await WishlistItem.count({ where: { productId: pB.id } })).toBe(0);
  });

  it('saved addresses are stamped and listed per workspace', async () => {
    const res = await call('post', custA, '/api/addresses', { label: 'Shop', name: 'Ravi', mobile: '9876543210', country: 'IN', stateCode: 'UP', city: 'Noida', pincode: '201309', address: 'Plot 5' });
    expect(res.status).toBe(201);
    expect((await SavedAddress.findOne({ where: { userId: custA.id } })).tenantId).toBe(A.id);
  });

  it("a customer cannot review another workspace's product", async () => {
    const res = await call('put', custA, `/api/products/${pB.id}/reviews`, { rating: 5, comment: 'x' });
    expect([400, 403, 404]).toContain(res.status);
    expect(await Review.count({ where: { productId: pB.id } })).toBe(0);
  });

  it("an attachment link is not issued across workspaces", async () => {
    const url = `/api/uploads/requirements/${Date.now()}-b.png`;
    await CartItem.create({ userId: custB.id, type: 'custom', nameEn: 'Part', nameHi: 'पार्ट', price: null, qty: 1, orderType: 'now', attachmentUrl: url, tenantId: B.id });
    const res = await call('get', adminA, `/api/uploads/signed-url?url=${encodeURIComponent(url)}`);
    expect([400, 404]).toContain(res.status);
  });
});

describe('tenant isolation: two customers of one workspace stay separate', () => {
  it('a second customer of the same workspace cannot see the first customer order', async () => {
    expect((await call('get', custA2, `/api/orders/${orderA.id}`)).status).toBe(403);
  });
});
