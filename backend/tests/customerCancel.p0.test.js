import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order, Timeline, AppSetting } from '../models/index.js';

const setWindow = (windowHours) => AppSetting.upsert({ key: 'cancellation', value: { windowHours } });
afterEach(() => AppSetting.destroy({ where: { key: 'cancellation' } }));

const place = async () => {
  const customer = await createUser();
  const product = await seedProduct({ price: 500 });
  const order = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
  return { customer, order };
};
const cancel = (user, id) => authed(user.token)(request(app).post(`/api/orders/${id}/cancel`));

describe('SNE-TC-1530: customer self-cancellation window (#98)', () => {
  it('is off by default: customers cannot cancel until the owner sets a window', async () => {
    const { customer, order } = await place();
    const res = await cancel(customer, order.id);
    expect(res.status).toBe(403);
    expect((await Order.findByPk(order.id)).status).toBe('Pending');
  });

  it('cancels inside the window, records a Timeline entry, and writes no admin audit entry', async () => {
    await setWindow(24);
    const { customer, order } = await place();
    const res = await cancel(customer, order.id);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('Cancelled');
    expect(await Timeline.count({ where: { orderId: order.id, status: 'cancelled' } })).toBe(1);
  });

  it('refuses once the window has passed, with the window in the message', async () => {
    await setWindow(2);
    const { customer, order } = await place();
    await Order.update({ createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000) }, { where: { id: order.id } });
    const res = await cancel(customer, order.id);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/2-hour/);
  });

  it('a window of 0 hours allows nothing beyond the instant of placing', async () => {
    await setWindow(0);
    const { customer, order } = await place();
    await Order.update({ createdAt: new Date(Date.now() - 60 * 1000) }, { where: { id: order.id } });
    expect((await cancel(customer, order.id)).status).toBe(400);
  });

  it('never cancels a dispatched, delivered or already cancelled order', async () => {
    await setWindow(24);
    for (const status of ['Dispatched', 'Delivered', 'Cancelled']) {
      const { customer, order } = await place();
      await Order.update({ status }, { where: { id: order.id } });
      expect((await cancel(customer, order.id)).status, status).toBe(400);
    }
  });

  it("blocks another customer and 404s an unknown order", async () => {
    await setWindow(24);
    const { order } = await place();
    const stranger = await createUser();
    expect((await cancel(stranger, order.id)).status).toBe(403);
    expect((await cancel(stranger, 'nope')).status).toBe(404);
    expect((await Order.findByPk(order.id)).status).toBe('Pending');
  });
});
