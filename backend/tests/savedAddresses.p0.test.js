import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';

const valid = (over = {}) => ({
  label: 'Warehouse', name: 'Ravi Kumar', mobile: '9876543210', country: 'IN',
  stateCode: 'UP', city: 'Noida', pincode: '201309', address: 'Plot 5, Sector 62', ...over
});

describe('SNE-TC-1430: saved addresses (#112)', () => {
  it('requires login', async () => {
    expect((await request(app).get('/api/addresses')).status).toBe(401);
  });

  it('saves, lists and deletes an address', async () => {
    const user = await createUser();
    const created = await authed(user.token)(request(app).post('/api/addresses')).send(valid());
    expect(created.status).toBe(201);
    expect(created.body.mobile).toBe('9876543210');

    const list = await authed(user.token)(request(app).get('/api/addresses'));
    expect(list.body).toHaveLength(1);
    expect(list.body[0].city).toBe('Noida');

    const del = await authed(user.token)(request(app).delete(`/api/addresses/${created.body.id}`));
    expect(del.status).toBe(200);
    expect((await authed(user.token)(request(app).get('/api/addresses'))).body).toHaveLength(0);
  });

  it('validates required fields and the mobile number', async () => {
    const user = await createUser();
    const noCity = await authed(user.token)(request(app).post('/api/addresses')).send(valid({ city: '' }));
    expect(noCity.status).toBe(400);
    const shortAddr = await authed(user.token)(request(app).post('/api/addresses')).send(valid({ address: 'ab' }));
    expect(shortAddr.status).toBe(400);
    const badMobile = await authed(user.token)(request(app).post('/api/addresses')).send(valid({ mobile: '123' }));
    expect(badMobile.status).toBe(400);
  });

  it("never lists or deletes another user's address", async () => {
    const a = await createUser();
    const b = await createUser();
    const mine = await authed(a.token)(request(app).post('/api/addresses')).send(valid());
    expect((await authed(b.token)(request(app).get('/api/addresses'))).body).toHaveLength(0);
    const del = await authed(b.token)(request(app).delete(`/api/addresses/${mine.body.id}`));
    expect(del.status).toBe(404);
    expect((await authed(a.token)(request(app).get('/api/addresses'))).body).toHaveLength(1);
  });

  it('caps the address book at 10', async () => {
    const user = await createUser();
    for (let i = 0; i < 10; i++) {
      const r = await authed(user.token)(request(app).post('/api/addresses')).send(valid({ label: `A${i}` }));
      expect(r.status).toBe(201);
    }
    const over = await authed(user.token)(request(app).post('/api/addresses')).send(valid());
    expect(over.status).toBe(400);
  });
});
