import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { User } from '../models/index.js';

const place = async (token, productId) =>
  (await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId, qty: 1 }] })).body;

const setup = async () => {
  const admin = await createUser({ role: 'admin' });
  const customer = await createUser();
  const product = await seedProduct({ price: 500 });
  const order = await place(customer.token, product.id);
  return { admin, customer, order };
};

describe('SNE-TC-1500: order support thread (#116)', () => {
  it('lets the customer and an admin converse on one order, oldest first, with roles', async () => {
    const { admin, customer, order } = await setup();
    const a = await authed(customer.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'When will this ship?' });
    expect(a.status).toBe(201);
    await new Promise((r) => setTimeout(r, 15));
    await authed(admin.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'Tomorrow.' });

    const list = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/messages`));
    expect(list.body.map((m) => [m.senderRole, m.body])).toEqual([['customer', 'When will this ship?'], ['admin', 'Tomorrow.']]);
    expect(list.body[1].senderName).toBe('SNE Support');
  });

  it("blocks another customer from reading or posting to someone else's thread", async () => {
    const { order } = await setup();
    const stranger = await createUser();
    expect((await authed(stranger.token)(request(app).get(`/api/orders/${order.id}/messages`))).status).toBe(403);
    expect((await authed(stranger.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'hi' })).status).toBe(403);
  });

  it('404s an unknown order and rejects empty or oversized messages', async () => {
    const { customer, order } = await setup();
    expect((await authed(customer.token)(request(app).get('/api/orders/nope/messages'))).status).toBe(404);
    expect((await authed(customer.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: '   ' })).status).toBe(400);
    expect((await authed(customer.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'x'.repeat(2001) })).status).toBe(400);
  });

  it('emails the customer on an admin reply, honours their opt-out, and never emails on a customer message', async () => {
    const { admin, customer, order } = await setup();
    globalThis.__sentEmails = [];
    await authed(customer.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'Question' });
    expect(globalThis.__sentEmails).toHaveLength(0);

    await authed(admin.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'Answer' });
    expect(globalThis.__sentEmails.filter((e) => e.to === customer.email)).toHaveLength(1);

    await User.update({ notificationPrefs: { orderUpdates: false } }, { where: { id: customer.id } });
    globalThis.__sentEmails = [];
    await authed(admin.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'Another' });
    expect(globalThis.__sentEmails.filter((e) => e.to === customer.email)).toHaveLength(0);
  });

  it('lists threads awaiting a reply (latest message from the customer), admin-only', async () => {
    const { admin, customer, order } = await setup();
    const answered = await place(customer.token, (await seedProduct({ price: 100 })).id);
    await authed(customer.token)(request(app).post(`/api/orders/${order.id}/messages`)).send({ body: 'Waiting on you' });
    await authed(customer.token)(request(app).post(`/api/orders/${answered.id}/messages`)).send({ body: 'Q' });
    await new Promise((r) => setTimeout(r, 15));
    await authed(admin.token)(request(app).post(`/api/orders/${answered.id}/messages`)).send({ body: 'A' });

    const res = await authed(admin.token)(request(app).get('/api/admin/support/unanswered'));
    const ids = res.body.threads.map((t) => t.orderId);
    expect(ids).toContain(order.id);
    expect(ids).not.toContain(answered.id);
    expect((await authed(customer.token)(request(app).get('/api/admin/support/unanswered'))).status).toBe(403);
  });
});
