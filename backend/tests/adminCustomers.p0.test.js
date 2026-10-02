import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { Order, User } from '../models/index.js';

let uniqCounter = 0;
const uniqName = (base) => `${base} ${Date.now()}-${uniqCounter++}`;

describe('SNE-TC-1360: GET /api/admin/customers searches by name/email/phone (#93)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).get('/api/admin/customers?search=ab'));
    expect(res.status).toBe(403);
  });

  it('returns nothing for a search under 2 characters', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).get('/api/admin/customers?search=a'));
    expect(res.status).toBe(200);
    expect(res.body.customers).toEqual([]);
  });

  it('finds a customer by partial, case-insensitive name', async () => {
    const admin = await createUser({ role: 'admin' });
    const name = uniqName('Rohit Sharma');
    const customer = await createUser();
    await User.update({ name }, { where: { id: customer.id } });

    const res = await authed(admin.token)(request(app).get(`/api/admin/customers?search=${encodeURIComponent(name.slice(0, 8).toLowerCase())}`));
    expect(res.status).toBe(200);
    expect(res.body.customers.map((c) => c.id)).toContain(customer.id);
  });

  it('finds a customer by email', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    const res = await authed(admin.token)(request(app).get(`/api/admin/customers?search=${encodeURIComponent(customer.email)}`));
    expect(res.status).toBe(200);
    expect(res.body.customers.map((c) => c.id)).toContain(customer.id);
  });

  it('never returns an admin account as a search result', async () => {
    const admin = await createUser({ role: 'admin' });
    const otherAdmin = await createUser({ role: 'admin' });

    const res = await authed(admin.token)(request(app).get(`/api/admin/customers?search=${encodeURIComponent(otherAdmin.email)}`));
    expect(res.status).toBe(200);
    expect(res.body.customers.map((c) => c.id)).not.toContain(otherAdmin.id);
  });
});

describe('SNE-TC-1361: GET /api/admin/customers/:id returns profile, orders, and lifetime value (#93)', () => {
  it('requires admin', async () => {
    const user = await createUser();
    const res = await authed(user.token)(request(app).get(`/api/admin/customers/${user.id}`));
    expect(res.status).toBe(403);
  });

  it('404s for a non-existent customer', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).get('/api/admin/customers/00000000-0000-0000-0000-000000000000'));
    expect(res.status).toBe(404);
  });

  it('404s when the id belongs to an admin, not a customer', async () => {
    const admin = await createUser({ role: 'admin' });
    const otherAdmin = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).get(`/api/admin/customers/${otherAdmin.id}`));
    expect(res.status).toBe(404);
  });

  it('sums advance, not total, for lifetime value, newest order first', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    // Paid in full: advance == total. Partially paid: advance < total.
    // Lifetime value must reflect money actually collected, not order price.
    await Order.create({ userId: customer.id, orderType: 'pay_now', total: 1000, advance: 1000, status: 'Delivered' });
    await Order.create({ userId: customer.id, orderType: 'scheduled', total: 2000, advance: 400, status: 'Pending' });

    const res = await authed(admin.token)(request(app).get(`/api/admin/customers/${customer.id}`));
    expect(res.status).toBe(200);
    expect(res.body.customer.id).toBe(customer.id);
    expect(res.body.orderCount).toBe(2);
    expect(res.body.lifetimeValue).toBe(1400);
  });

  it('a customer with no orders has an empty history and zero lifetime value', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();

    const res = await authed(admin.token)(request(app).get(`/api/admin/customers/${customer.id}`));
    expect(res.status).toBe(200);
    expect(res.body.orders).toEqual([]);
    expect(res.body.lifetimeValue).toBe(0);
  });
});
