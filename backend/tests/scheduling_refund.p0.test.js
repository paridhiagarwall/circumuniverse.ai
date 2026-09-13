import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct } from './helpers.js';

// Covers the Order Now / Schedule for Later redesign's remaining server-side
// rules: dispatch blocked until fully paid, dispatch-date reschedule capped
// at 2 uses, and the admin-only case-by-case refund action.

const mockRefund = vi.fn(async (paymentId, { amount }) => ({ id: `rfnd_mock_${paymentId}`, amount }));
vi.mock('../config/razorpay.js', () => ({
  default: () => ({ payments: { refund: mockRefund } })
}));

const createUnpaidOrder = async (token, productId) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId, qty: 1 }] });
  return res.body;
};

describe('SNE-TC-0934: updateOrder blocks dispatch until the order is fully paid', () => {
  it('rejects Dispatched/Delivered while paymentStatus is not Paid, allows once Paid', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(customer.token, product.id);

    const blocked = await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'Dispatched' });
    expect(blocked.status).toBe(400);

    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ paymentStatus: 'Paid' });
    const allowed = await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'Dispatched' });
    expect(allowed.status).toBe(200);
    expect(allowed.body.status).toBe('Dispatched');
  });

  it('allows Cancelled regardless of payment status', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(customer.token, product.id);

    const res = await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'Cancelled' });
    expect(res.status).toBe(200);
  });
});

describe('SNE-TC-0935: rescheduleOrder validates ownership, order type, and status', () => {
  it('rejects a non-owner', async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(owner.token, product.id);
    const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const res = await request(app).put(`/api/orders/${order.id}/reschedule`).set('Authorization', `Bearer ${stranger.token}`)
      .send({ deliveryDate: tomorrow });
    expect(res.status).toBe(403);
  });

  it('rejects rescheduling an Order Now (immediate) order — it has no dispatch date to move', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const reschedRes = await request(app).put(`/api/orders/${res.body.id}/reschedule`).set('Authorization', `Bearer ${user.token}`)
      .send({ deliveryDate: tomorrow });
    expect(reschedRes.status).toBe(400);
  });

  it('rejects a past date', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const res = await request(app).put(`/api/orders/${order.id}/reschedule`).set('Authorization', `Bearer ${user.token}`)
      .send({ deliveryDate: yesterday });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0936: rescheduleOrder is capped at 2 uses', () => {
  it('allows exactly 2 reschedules then rejects a 3rd', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const dateNDaysOut = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

    const first = await request(app).put(`/api/orders/${order.id}/reschedule`).set('Authorization', `Bearer ${user.token}`)
      .send({ deliveryDate: dateNDaysOut(5) });
    expect(first.status).toBe(200);
    expect(first.body.rescheduleCount).toBe(1);

    const second = await request(app).put(`/api/orders/${order.id}/reschedule`).set('Authorization', `Bearer ${user.token}`)
      .send({ deliveryDate: dateNDaysOut(10) });
    expect(second.status).toBe(200);
    expect(second.body.rescheduleCount).toBe(2);

    const third = await request(app).put(`/api/orders/${order.id}/reschedule`).set('Authorization', `Bearer ${user.token}`)
      .send({ deliveryDate: dateNDaysOut(15) });
    expect(third.status).toBe(400);
  });
});

describe('SNE-TC-0937: rescheduleOrder blocks once the order has shipped', () => {
  it('rejects a reschedule attempt on a Dispatched order', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ paymentStatus: 'Paid' });
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'Dispatched' });

    const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const res = await request(app).put(`/api/orders/${order.id}/reschedule`).set('Authorization', `Bearer ${user.token}`)
      .send({ deliveryDate: tomorrow });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0938: refundOrder is admin-only and Cancelled-only', () => {
  it('rejects a non-admin', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const res = await request(app).post(`/api/orders/${order.id}/refund`).set('Authorization', `Bearer ${user.token}`).send({});
    expect(res.status).toBe(403);
  });

  it('rejects a non-Cancelled order', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const res = await request(app).post(`/api/orders/${order.id}/refund`).set('Authorization', `Bearer ${admin.token}`).send({});
    expect(res.status).toBe(400);
  });

  it('rejects an order with no captured payment', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'Cancelled' });
    const res = await request(app).post(`/api/orders/${order.id}/refund`).set('Authorization', `Bearer ${admin.token}`).send({});
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0939: refundOrder defaults to the full advance paid, supports a partial amount', () => {
  it('refunds the full advance when no amount is given', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    // Simulate a captured 20% advance directly (payment mechanics are covered
    // by razorpay.p0.test.js — this test is about the refund rules only).
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`)
      .send({ paymentStatus: 'Advance Paid' });
    const { Order } = await import('../models/index.js');
    await Order.update({ advance: 200, razorpayPaymentId: 'pay_captured_1' }, { where: { id: order.id } });
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'Cancelled' });

    const res = await request(app).post(`/api/orders/${order.id}/refund`).set('Authorization', `Bearer ${admin.token}`).send({});
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe('Refunded');
    expect(mockRefund).toHaveBeenCalledWith('pay_captured_1', { amount: 20000 }); // ₹200 in paise
  });

  it('refunds a partial amount when specified, rejects more than what was paid', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const { Order } = await import('../models/index.js');
    await Order.update({ advance: 200, razorpayPaymentId: 'pay_captured_2' }, { where: { id: order.id } });
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'Cancelled' });

    const tooMuch = await request(app).post(`/api/orders/${order.id}/refund`).set('Authorization', `Bearer ${admin.token}`).send({ amount: 500 });
    expect(tooMuch.status).toBe(400);

    const partial = await request(app).post(`/api/orders/${order.id}/refund`).set('Authorization', `Bearer ${admin.token}`).send({ amount: 100 });
    expect(partial.status).toBe(200);
    expect(mockRefund).toHaveBeenCalledWith('pay_captured_2', { amount: 10000 });
  });
});

describe('SNE-TC-0940: order tracking timeline — correct seed step, real chronological order, placeholders superseded', () => {
  it('a priced catalog order gets "Order Placed", not the quotation-flow "Requirement Received"', async () => {
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const labels = order.timeline.map(t => t.status);
    expect(labels).toContain('order_placed');
    expect(labels).not.toContain('pending'); // 'pending' = the 'Requirement Received' status
    expect(labels).not.toContain('processing'); // 'processing' = the 'Quotation Shared' status
  });

  it('a pure custom/unpriced order still gets the quotation-flow "Requirement Received" + "Quotation Shared"', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom Bracket', qty: 1 }] });
    const labels = res.body.timeline.map(t => t.status);
    expect(labels).toEqual(expect.arrayContaining(['pending', 'processing']));
    expect(labels).not.toContain('order_placed');
  });

  it('timeline entries always return in real chronological order regardless of DB row-storage order', async () => {
    // Timeline has no createdAt column (see models/Timeline.js) — rows carry
    // their own `date`, and without an explicit ORDER BY, Postgres does not
    // guarantee physical/return order matches insertion order. Directly
    // rewriting `date` out of insertion order below reproduces exactly the
    // scenario that made "Payment Paid" render before "Payment Initiated" in
    // production, and proves the include's explicit ordering fixes it.
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    const { Timeline } = await import('../models/index.js');
    await Timeline.create({ status: 'a_step', label: 'A', done: true, date: '2020-01-01T00:00:00.000Z', orderId: order.id });
    await Timeline.create({ status: 'b_step', label: 'B', done: true, date: '2019-01-01T00:00:00.000Z', orderId: order.id }); // inserted 2nd, dated earlier

    const res = await request(app).get(`/api/orders/${order.id}`).set('Authorization', `Bearer ${user.token}`);
    const dated = res.body.timeline.filter(t => t.date);
    const dates = dated.map(t => t.date);
    expect(dates).toEqual([...dates].sort()); // ascending by date, not insertion order
    // b_step (dated 2019) precedes order_placed (dated "now") despite being
    // inserted after it — proves this is genuinely date order, not luck.
    expect(res.body.timeline[0].status).toBe('b_step');
  });

  it('marking an order Dispatched supersedes the "Ready to Dispatch" placeholder rather than leaving it dangling', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await createUnpaidOrder(user.token, product.id);
    await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ paymentStatus: 'Paid' });

    const beforeDispatch = await request(app).get(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`);
    // Not present yet here — 'Ready to Dispatch' is only written by
    // finalizeOrderPayment (the real Razorpay path), not this test's direct
    // paymentStatus update; seed it manually to exercise the supersede logic.
    const { Timeline } = await import('../models/index.js');
    await Timeline.create({ status: 'ready_to_dispatch', label: 'Ready to Dispatch', done: false, orderId: order.id });
    expect(beforeDispatch.status).toBe(200);

    const dispatchRes = await request(app).put(`/api/orders/${order.id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'Dispatched' });
    expect(dispatchRes.status).toBe(200);
    expect(dispatchRes.body.timeline.some(t => t.status === 'ready_to_dispatch')).toBe(false);
    expect(dispatchRes.body.timeline.some(t => t.status === 'dispatched' && t.done)).toBe(true);
  });
});
