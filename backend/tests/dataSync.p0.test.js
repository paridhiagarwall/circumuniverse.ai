import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { User } from '../models/index.js';
import { sanitizeUpdates } from '../utils/profileFields.js';

const putProfile = (user, body) => authed(user.token)(request(app).put('/api/auth/profile')).send(body);

describe('SNE-TC-1202: profile updates never drop saved address data', () => {
  const full = { addressLine: '12 MG Road', village: 'Camp', district: 'Pune', country: 'IN', stateCode: 'MH', city: 'Pune', pincode: '411001' };

  it('a partial address merges into what is already saved', async () => {
    const user = await createUser();
    await putProfile(user, { address: full });
    const res = await putProfile(user, { address: { city: 'Nashik', pincode: '422001' } });
    expect(res.status).toBe(200);
    expect((await User.findByPk(user.id)).address).toEqual({ ...full, city: 'Nashik', pincode: '422001' });
  });

  it('sending an empty string still clears a field on purpose', async () => {
    const user = await createUser();
    await putProfile(user, { address: full });
    await putProfile(user, { address: { village: '' } });
    expect((await User.findByPk(user.id)).address).toEqual({ ...full, village: '' });
  });

  it.each([['a string', 'Pune'], ['null', null], ['an array', ['x']]])('rejects an address that is %s and keeps the saved one', async (_l, bad) => {
    const user = await createUser();
    await putProfile(user, { address: full });
    const res = await putProfile(user, { address: bad });
    expect(res.status).toBe(400);
    expect((await User.findByPk(user.id)).address).toEqual(full);
  });

  it('a profile update without an address leaves the address alone', async () => {
    const user = await createUser();
    await putProfile(user, { address: full });
    await putProfile(user, { companyName: 'Sharma Motors' });
    expect((await User.findByPk(user.id)).address).toEqual(full);
  });

  it('Circumly address updates keep any extra keys already on the address', () => {
    const existing = { ...full, landmark: 'near the temple' };
    const { changes } = sanitizeUpdates({ city: 'Nashik' }, { name: 'A', phoneCountry: 'IN', address: existing, notificationPrefs: null });
    expect(changes.address).toEqual({ ...existing, city: 'Nashik' });
  });
});
