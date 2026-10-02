import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { AdminAuditLog, Order } from '../models/index.js';

vi.mock('../config/razorpay.js', () => ({
  default: () => ({ payments: { refund: vi.fn(async (id, { amount }) => ({ id: `rfnd_${id}`, amount })) } })
}));

const place = async (token, productId) =>
  (await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId, qty: 1 }] })).body;

const entries = (targetId, action) => AdminAuditLog.findAll({ where: { targetId, action }, order: [['createdAt', 'ASC']] });

describe('SNE-TC-1460: admin order actions are attributed (#82)', () => {
  it('records which admin changed an order status and payment status, with from/to', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await place(customer.token, product.id);

    await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ paymentStatus: 'Paid', status: 'Processing' });
    const [entry] = await entries(order.id, 'update_order');
    expect(entry.adminId).toBe(admin.id);
    expect(entry.details.status).toEqual({ from: 'Pending', to: 'Processing' });
    expect(entry.details.paymentStatus.to).toBe('Paid');
  });

  it('does not record a no-op update', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await place(customer.token, product.id);
    await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status: 'Pending' });
    expect(await entries(order.id, 'update_order')).toHaveLength(0);
  });

  it('records bulk status updates per order, and nothing for a rejected transition', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const ok = await place(customer.token, product.id);
    const blocked = await place(customer.token, product.id);
    await authed(admin.token)(request(app).put(`/api/orders/${ok.id}`)).send({ paymentStatus: 'Paid' });
    await AdminAuditLog.destroy({ where: { targetId: ok.id } });

    await authed(admin.token)(request(app).put('/api/orders/bulk/status')).send({ orderIds: [ok.id, blocked.id], status: 'Dispatched' });
    expect(await entries(ok.id, 'update_order')).toHaveLength(1);
    expect(await entries(blocked.id, 'update_order')).toHaveLength(0);
  });

  it('records a refund with the amount', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    const order = await place(customer.token, product.id);
    await Order.update({ paymentStatus: 'Advance Paid', advance: 200, razorpayPaymentId: 'pay_x', status: 'Cancelled' }, { where: { id: order.id } });

    const res = await authed(admin.token)(request(app).post(`/api/orders/${order.id}/refund`)).send({});
    expect(res.status).toBe(200);
    const [entry] = await entries(order.id, 'refund_order');
    expect(entry.adminId).toBe(admin.id);
    expect(entry.details.amount).toBe(200);
  });

  it('records providing a quotation', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const placed = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
      .send({ orderType: 'later', items: [{ type: 'custom', nameEn: 'Special part', qty: 1 }] })).body;
    await authed(admin.token)(request(app).post(`/api/orders/${placed.id}/items/${placed.items[0].id}/quotations`)).send({ quotedAmount: 750 });
    const [entry] = await entries(placed.id, 'provide_quotation');
    expect(entry.adminId).toBe(admin.id);
    expect(entry.details).toMatchObject({ quotedAmount: 750, version: 1 });
  });
});
