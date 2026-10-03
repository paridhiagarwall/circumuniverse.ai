import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order, OrderItem, OrderCharge, ProductStock, Timeline } from '../models/index.js';

const overrides = vi.hoisted(() => ({}));
vi.mock('../utils/settings.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, getSetting: async (key) => (overrides[key] ? { ...real.defaultsFor(key), ...overrides[key] } : real.getSetting(key)) };
});
const created = [];
vi.mock('../config/razorpay.js', () => ({
  default: () => ({ orders: { create: async (p) => { created.push(p); return { id: `order_mock_${p.receipt}`, amount: p.amount, amount_paid: 0, amount_due: p.amount }; }, fetch: async (id) => ({ id }) } })
}));
beforeEach(() => { for (const k of Object.keys(overrides)) delete overrides[k]; created.length = 0; });

const place = async (customer, lines, extra = {}) =>
  (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
    .send({ orderType: 'now', items: lines.map(([productId, qty]) => ({ type: 'product', productId, qty })), ...extra })).body;
const edit = (user, id, items) => authed(user.token)(request(app).put(`/api/orders/${id}/edit`)).send({ items });
const track = (admin, productId, quantity) => authed(admin.token)(request(app).put(`/api/admin/stock/${productId}`)).send({ quantity });
const qtyOf = async (productId) => (await ProductStock.findByPk(productId))?.quantity;

describe('SNE-TC-1610: edit an order before payment (#117)', () => {
  it('changes a quantity and recomputes the total, then the new total is what gets paid', async () => {
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    const order = await place(customer, [[product.id, 2]]);
    expect(order.total).toBe(200);
    const res = await edit(customer, order.id, [{ orderItemId: order.items[0].id, qty: 5 }]);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(500);
    expect(res.body.items[0].qty).toBe(5);
    expect((await Timeline.count({ where: { orderId: order.id, status: 'order_edited' } }))).toBe(1);

    const rz = await authed(customer.token)(request(app).post(`/api/orders/${order.id}/razorpay/create`)).send({ paymentMethod: 'pay_now' });
    expect(rz.status).toBe(200);
    expect(created.at(-1).amount).toBe(50000);
  });

  it('reprices a changed line from the price breaks for the new quantity, and recomputes GST', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    await authed(admin.token)(request(app).put(`/api/admin/price-tiers/${product.id}`)).send({ tiers: [{ minQty: 10, unitPrice: 90 }] });
    const order = await place(customer, [[product.id, 2]], { applyGst: true, gstNumber: '09ABCDE1234F1Z5' });
    const res = await edit(customer, order.id, [{ orderItemId: order.items[0].id, qty: 10 }]);
    expect(res.body.items[0].price).toBe(90);
    expect(res.body.total).toBeCloseTo(900 * 1.18, 6);
    expect(res.body.gstAmount).toBeCloseTo(162, 6);
  });

  it('removes a line (qty 0) but never the last one', async () => {
    const customer = await createUser();
    const a = await seedProduct({ price: 100 });
    const b = await seedProduct({ price: 50 });
    const order = await place(customer, [[a.id, 1], [b.id, 2]]);
    const [ia, ib] = [order.items.find((i) => i.productId === a.id), order.items.find((i) => i.productId === b.id)];
    const removed = await edit(customer, order.id, [{ orderItemId: ia.id, qty: 0 }]);
    expect(removed.status).toBe(200);
    expect(removed.body.items).toHaveLength(1);
    expect(removed.body.total).toBe(100);
    const last = await edit(customer, order.id, [{ orderItemId: ib.id, qty: 0 }]);
    expect(last.status).toBe(400);
    expect(last.body.message).toMatch(/at least one item/);
    expect(await OrderItem.count({ where: { orderId: order.id } })).toBe(1);
  });

  it('recomputes freight and the repeat-customer discount for the new subtotal', async () => {
    overrides.freight = { enabled: true, flatAmount: 150, freeAboveSubtotal: 1000 };
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    const order = await place(customer, [[product.id, 5]]);
    expect(order.total).toBe(650);
    const up = await edit(customer, order.id, [{ orderItemId: order.items[0].id, qty: 10 }]);
    expect(up.body.total).toBe(1000);
    expect(await OrderCharge.count({ where: { orderId: order.id } })).toBe(0);
    const down = await edit(customer, order.id, [{ orderItemId: order.items[0].id, qty: 3 }]);
    expect(down.body.total).toBe(450);
    expect((await OrderCharge.findByPk(order.id)).freight).toBe(150);
  });

  it('refuses anyone but the owner, unknown orders and items, and bad quantities', async () => {
    const customer = await createUser();
    const stranger = await createUser();
    const product = await seedProduct({ price: 100 });
    const order = await place(customer, [[product.id, 2]]);
    const id = order.items[0].id;
    expect((await edit(stranger, order.id, [{ orderItemId: id, qty: 1 }])).status).toBe(403);
    expect((await edit(customer, 'nope', [{ orderItemId: id, qty: 1 }])).status).toBe(404);
    expect((await edit(customer, order.id, [{ orderItemId: 'ghost', qty: 1 }])).status).toBe(400);
    for (const qty of [-1, 1.5, 'x', 200000]) {
      expect((await edit(customer, order.id, [{ orderItemId: id, qty }])).status, String(qty)).toBe(400);
    }
    expect((await edit(customer, order.id, [])).status).toBe(400);
    expect((await edit(customer, order.id, [{ orderItemId: id, qty: 1 }, { orderItemId: id, qty: 2 }])).status).toBe(400);
    expect((await Order.findByPk(order.id)).total).toBe(200);
  });

  it('is locked once the order is paid, processed, cancelled, or a payment has been started', async () => {
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    for (const patch of [{ paymentStatus: 'Paid' }, { paymentStatus: 'Advance Paid' }, { status: 'Processing' }, { status: 'Cancelled' }, { razorpayOrderId: 'order_x' }]) {
      const order = await place(customer, [[product.id, 2]]);
      await Order.update(patch, { where: { id: order.id } });
      const res = await edit(customer, order.id, [{ orderItemId: order.items[0].id, qty: 1 }]);
      expect(res.status, JSON.stringify(patch)).toBe(400);
      expect((await OrderItem.findByPk(order.items[0].id)).qty).toBe(2);
    }
  });

  it('leaves custom (quoted) lines alone', async () => {
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    const placed = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`).send({
      orderType: 'later', items: [{ type: 'product', productId: product.id, qty: 1 }, { type: 'custom', nameEn: 'Special part', qty: 1 }]
    })).body;
    const custom = placed.items.find((i) => i.type === 'custom');
    const res = await edit(customer, placed.id, [{ orderItemId: custom.id, qty: 3 }]);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/custom item/);
  });

  it('keeps stock right: more takes stock, fewer gives it back, a shortage changes nothing, and a later cancel restores only what is still held', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    await track(admin, product.id, 10);
    const order = await place(customer, [[product.id, 3]]);
    const id = order.items[0].id;
    expect(await qtyOf(product.id)).toBe(7);

    expect((await edit(customer, order.id, [{ orderItemId: id, qty: 6 }])).status).toBe(200);
    expect(await qtyOf(product.id)).toBe(4);
    expect((await edit(customer, order.id, [{ orderItemId: id, qty: 2 }])).status).toBe(200);
    expect(await qtyOf(product.id)).toBe(8);

    const tooMany = await edit(customer, order.id, [{ orderItemId: id, qty: 50 }]);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toMatch(/Only 8 left/);
    expect(await qtyOf(product.id)).toBe(8);
    expect((await OrderItem.findByPk(id)).qty).toBe(2);

    await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status: 'Cancelled' });
    expect(await qtyOf(product.id)).toBe(10);
  });

  it('removing a tracked line gives its stock back', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const a = await seedProduct({ price: 100 });
    const b = await seedProduct({ price: 100 });
    await track(admin, a.id, 5);
    const order = await place(customer, [[a.id, 2], [b.id, 1]]);
    expect(await qtyOf(a.id)).toBe(3);
    await edit(customer, order.id, [{ orderItemId: order.items.find((i) => i.productId === a.id).id, qty: 0 }]);
    expect(await qtyOf(a.id)).toBe(5);
  });
});
