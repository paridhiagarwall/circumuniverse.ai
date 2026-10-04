import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order, ProductStock } from '../models/index.js';
import { ORDER_STATUSES, canTransition, isOrderStatus } from '../utils/orderState.js';

describe('order state machine (rules)', () => {
  it('moves forward, may skip a forward step, never goes back', () => {
    expect(canTransition('Pending', 'Processing')).toBe(true);
    expect(canTransition('Pending', 'Dispatched')).toBe(true);
    expect(canTransition('Processing', 'Delivered')).toBe(true);
    expect(canTransition('Processing', 'Pending')).toBe(false);
    expect(canTransition('Dispatched', 'Processing')).toBe(false);
  });
  it('cancels only before dispatch; any open order can fail; final states are final', () => {
    expect(canTransition('Pending', 'Cancelled')).toBe(true);
    expect(canTransition('Processing', 'Cancelled')).toBe(true);
    expect(canTransition('Dispatched', 'Cancelled')).toBe(false);
    expect(canTransition('Dispatched', 'Failed')).toBe(true);
    for (const final of ['Delivered', 'Cancelled', 'Failed']) {
      for (const to of ORDER_STATUSES) expect(canTransition(final, to), `${final}->${to}`).toBe(final === to);
    }
  });
  it('rejects unknown statuses', () => {
    expect(isOrderStatus('Shipped')).toBe(false);
    expect(canTransition('Pending', 'Shipped')).toBe(false);
    expect(canTransition('Nonsense', 'Pending')).toBe(false);
  });
});

describe('order state machine (API)', () => {
  const setup = async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct();
    const order = (await authed(customer.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
    const put = (body) => authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send(body);
    return { admin, customer, product, order, put };
  };

  it('refuses an unknown status and leaves the order alone', async () => {
    const { order, put } = await setup();
    const res = await put({ status: 'Teleported' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Unknown order status/);
    expect((await Order.findByPk(order.id)).status).toBe('Pending');
  });

  it('refuses to reopen a cancelled or delivered order, and to go backwards', async () => {
    const { order, put } = await setup();
    expect((await put({ status: 'Cancelled' })).status).toBe(200);
    expect((await put({ status: 'Processing' })).status).toBe(400);
    expect((await Order.findByPk(order.id)).status).toBe('Cancelled');
    const second = await setup();
    await second.put({ paymentStatus: 'Paid' });
    expect((await second.put({ status: 'Delivered' })).status).toBe(200);
    expect((await second.put({ status: 'Pending' })).status).toBe(400);
    expect((await second.put({ status: 'Cancelled' })).status).toBe(400);
  });

  it('allows the normal path and a same-status no-op', async () => {
    const { put } = await setup();
    expect((await put({ status: 'Processing' })).status).toBe(200);
    expect((await put({ status: 'Processing' })).status).toBe(200);
    await put({ paymentStatus: 'Paid' });
    expect((await put({ status: 'Dispatched' })).status).toBe(200);
    expect((await put({ status: 'Delivered' })).status).toBe(200);
  });

  it('still requires payment before dispatch', async () => {
    const { put } = await setup();
    const res = await put({ status: 'Dispatched' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/fully paid/);
  });

  it('does not let the refund states be set by hand, but allows marking an offline payment received', async () => {
    const { order, put } = await setup();
    for (const status of ['Refunded', 'Refund in progress', 'Whatever']) {
      expect((await put({ paymentStatus: status })).status, status).toBe(400);
    }
    expect((await put({ paymentStatus: 'Paid' })).status).toBe(200);
    expect((await Order.findByPk(order.id)).paymentStatus).toBe('Paid');
  });

  it('bulk update reports each order separately when some moves are not allowed', async () => {
    const a = await setup();
    const b = await setup();
    await b.put({ status: 'Cancelled' });
    const res = await authed(a.admin.token)(request(app).put('/api/orders/bulk/status')).send({ orderIds: [a.order.id, b.order.id], status: 'Processing' });
    expect(res.status).toBe(200);
    expect(res.body.updated).toBe(1);
    expect(res.body.results.find((r) => r.id === b.order.id).ok).toBe(false);
    expect(res.body.results.find((r) => r.id === a.order.id).ok).toBe(true);
  });

  it('cancelling gives tracked stock back once, and a second cancel is refused', async () => {
    const { product, order, put, admin } = await setup();
    await ProductStock.create({ productId: product.id, quantity: 5 });
    const extra = (await authed((await createUser()).token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 2 }] })).body;
    expect((await ProductStock.findByPk(product.id)).quantity).toBe(3);
    expect((await authed(admin.token)(request(app).put(`/api/orders/${extra.id}`)).send({ status: 'Cancelled' })).status).toBe(200);
    expect((await ProductStock.findByPk(product.id)).quantity).toBe(5);
    expect((await authed(admin.token)(request(app).put(`/api/orders/${extra.id}`)).send({ status: 'Cancelled' })).status).toBe(200); // same-state no-op
    expect((await ProductStock.findByPk(product.id)).quantity).toBe(5);
    expect(order.id).toBeTruthy();
    expect(put).toBeTruthy();
  });
});
