import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { PushSubscription, Order, User } from '../models/index.js';

const send = vi.hoisted(() => vi.fn());
vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification: send } }));

beforeEach(() => { send.mockReset(); send.mockResolvedValue({}); });
afterEach(() => vi.unstubAllEnvs());
const enable = () => { vi.stubEnv('VAPID_PUBLIC_KEY', 'BPublicKeyExample'); vi.stubEnv('VAPID_PRIVATE_KEY', 'privateKeyExample'); };

const sub = (n = 'a') => ({ endpoint: `https://push.example.com/${n}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, keys: { p256dh: 'p256', auth: 'authsecret' } });

describe('SNE-TC-1570: web push (#108)', () => {
  it('is inert without VAPID keys: no public key, subscribing refused, nothing sent', async () => {
    const user = await createUser();
    expect((await authed(user.token)(request(app).get('/api/push/public-key'))).body.publicKey).toBeNull();
    expect((await authed(user.token)(request(app).post('/api/push/subscribe')).send(sub())).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it('needs login', async () => {
    expect((await request(app).get('/api/push/public-key')).status).toBe(401);
    expect((await request(app).post('/api/push/subscribe').send(sub())).status).toBe(401);
  });

  it('exposes the public key when configured and stores a subscription once per endpoint', async () => {
    enable();
    const user = await createUser();
    expect((await authed(user.token)(request(app).get('/api/push/public-key'))).body.publicKey).toBe('BPublicKeyExample');
    const s = sub();
    expect((await authed(user.token)(request(app).post('/api/push/subscribe')).send(s)).status).toBe(201);
    expect((await authed(user.token)(request(app).post('/api/push/subscribe')).send(s)).status).toBe(201);
    expect(await PushSubscription.count({ where: { endpoint: s.endpoint } })).toBe(1);
  });

  it('moves a browser subscription to the account that signs in on it', async () => {
    enable();
    const a = await createUser();
    const b = await createUser();
    const s = sub();
    await authed(a.token)(request(app).post('/api/push/subscribe')).send(s);
    await authed(b.token)(request(app).post('/api/push/subscribe')).send(s);
    const row = await PushSubscription.findOne({ where: { endpoint: s.endpoint } });
    expect(row.userId).toBe(b.id);
  });

  it('rejects a malformed subscription (non-https endpoint, missing keys)', async () => {
    enable();
    const user = await createUser();
    expect((await authed(user.token)(request(app).post('/api/push/subscribe')).send({ endpoint: 'http://insecure.example/x', keys: { p256dh: 'a', auth: 'b' } })).status).toBe(400);
    expect((await authed(user.token)(request(app).post('/api/push/subscribe')).send({ endpoint: 'https://ok.example/x', keys: {} })).status).toBe(400);
  });

  it("unsubscribes only the caller's own subscription", async () => {
    enable();
    const a = await createUser();
    const b = await createUser();
    const s = sub();
    await authed(a.token)(request(app).post('/api/push/subscribe')).send(s);
    await authed(b.token)(request(app).delete('/api/push/subscribe')).send({ endpoint: s.endpoint });
    expect(await PushSubscription.count({ where: { endpoint: s.endpoint } })).toBe(1);
    await authed(a.token)(request(app).delete('/api/push/subscribe')).send({ endpoint: s.endpoint });
    expect(await PushSubscription.count({ where: { endpoint: s.endpoint } })).toBe(0);
  });

  const placeAndAdvance = async (customer, status = 'Processing') => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    const order = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
    await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status });
    return order;
  };

  it('pushes to every subscribed device when an order status changes, with a link to the order', async () => {
    enable();
    const customer = await createUser();
    await authed(customer.token)(request(app).post('/api/push/subscribe')).send(sub('phone'));
    await authed(customer.token)(request(app).post('/api/push/subscribe')).send(sub('laptop'));
    const order = await placeAndAdvance(customer, 'Processing');

    expect(send).toHaveBeenCalledTimes(2);
    const payload = JSON.parse(send.mock.calls[0][1]);
    expect(payload).toMatchObject({ title: 'Order Processing', url: `/order/${order.id}` });
  });

  it('honours the order-updates opt-out and sends nothing without a subscription', async () => {
    enable();
    const optedOut = await createUser();
    await authed(optedOut.token)(request(app).post('/api/push/subscribe')).send(sub());
    await User.update({ notificationPrefs: { orderUpdates: false } }, { where: { id: optedOut.id } });
    await placeAndAdvance(optedOut, 'Processing');
    const none = await createUser();
    await placeAndAdvance(none, 'Processing');
    expect(send).not.toHaveBeenCalled();
  });

  it('deletes a subscription the push service reports gone, and a push failure never blocks the order update', async () => {
    enable();
    const customer = await createUser();
    const gone = sub('gone');
    await authed(customer.token)(request(app).post('/api/push/subscribe')).send(gone);
    send.mockRejectedValue(Object.assign(new Error('Gone'), { statusCode: 410 }));
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 500 });
    const order = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
    const res = await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status: 'Processing' });
    expect(res.status).toBe(200);
    expect((await Order.findByPk(order.id)).status).toBe('Processing');
    expect(await PushSubscription.count({ where: { endpoint: gone.endpoint } })).toBe(0);

    // A transient failure keeps the subscription and still never blocks the action.
    const keep = sub('keep');
    await authed(customer.token)(request(app).post('/api/push/subscribe')).send(keep);
    send.mockRejectedValue(Object.assign(new Error('boom'), { statusCode: 500 }));
    expect((await authed(admin.token)(request(app).put(`/api/orders/${order.id}`)).send({ status: 'Dispatched', paymentStatus: 'Paid' })).status).toBe(200);
    expect(await PushSubscription.count({ where: { endpoint: keep.endpoint } })).toBe(1);
  });
});
