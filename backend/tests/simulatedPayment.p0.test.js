import { describe, it, expect, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order } from '../models/index.js';

afterEach(() => vi.unstubAllEnvs());

const placeOrder = async () => {
  const customer = await createUser();
  const product = await seedProduct();
  const order = (await authed(customer.token)(request(app).post('/api/orders')).send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
  return { customer, order };
};
const pay = (customer, order) => authed(customer.token)(request(app).post(`/api/orders/${order.id}/pay`)).send({ paymentMethod: 'pay_now' });

describe('the simulated pay endpoint cannot be used to skip payment in production', () => {
  it('is refused in production and the order stays unpaid', async () => {
    const { customer, order } = await placeOrder();
    vi.stubEnv('NODE_ENV', 'production');
    const res = await pay(customer, order);
    expect(res.status).toBe(404);
    vi.unstubAllEnvs();
    expect((await Order.findByPk(order.id)).paymentStatus).not.toBe('Paid');
  });

  it('can be switched on deliberately with ALLOW_SIMULATED_PAYMENTS', async () => {
    const { customer, order } = await placeOrder();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ALLOW_SIMULATED_PAYMENTS', 'true');
    expect((await pay(customer, order)).status).toBe(200);
  });

  it('still works outside production (tests and local demos)', async () => {
    const { customer, order } = await placeOrder();
    expect((await pay(customer, order)).status).toBe(200);
  });
});
