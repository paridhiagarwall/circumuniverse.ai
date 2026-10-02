import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { AppSetting, AdminAuditLog } from '../models/index.js';
import { defaultsFor, SETTINGS } from '../utils/settings.js';

const reset = (key) => AppSetting.destroy({ where: { key } });

describe('SNE-TC-1510: owner-configurable settings', () => {
  it('every setting defaults to "changes nothing" and the admin schema describes each field', async () => {
    // Defaults are checked on the registry itself, not by wiping the table:
    // other test files configure settings concurrently in the same database.
    expect(defaultsFor('freight')).toEqual({ enabled: false, flatAmount: 0, freeAboveSubtotal: null });
    expect(defaultsFor('loyalty').enabled).toBe(false);
    expect(defaultsFor('cancellation').windowHours).toBeNull();
    expect(defaultsFor('seller').gstin).toBe('');
    expect(Object.keys(SETTINGS)).toEqual(expect.arrayContaining(['seller', 'cancellation', 'freight', 'loyalty', 'leadTime', 'legal', 'retention']));

    const admin = await createUser({ role: 'admin' });
    const res = await authed(admin.token)(request(app).get('/api/admin/settings'));
    expect(res.status).toBe(200);
    expect(res.body.schema.freight.fields.enabled.type).toBe('bool');
  });

  it('is admin-only to read and write', async () => {
    const user = await createUser();
    expect((await authed(user.token)(request(app).get('/api/admin/settings'))).status).toBe(403);
    expect((await authed(user.token)(request(app).put('/api/admin/settings/freight')).send({})).status).toBe(403);
  });

  it('saves a valid setting, audits which setting changed, and reads it back', async () => {
    const admin = await createUser({ role: 'admin' });
    await reset('freight');
    const res = await authed(admin.token)(request(app).put('/api/admin/settings/freight')).send({ enabled: true, flatAmount: 150, freeAboveSubtotal: 5000 });
    expect(res.status).toBe(200);
    const back = await authed(admin.token)(request(app).get('/api/admin/settings'));
    expect(back.body.values.freight).toEqual({ enabled: true, flatAmount: 150, freeAboveSubtotal: 5000 });
    const log = await AdminAuditLog.findOne({ where: { action: 'update_setting', targetId: 'freight', adminId: admin.id } });
    expect(log).toBeTruthy();
    await reset('freight');
  });

  it('rejects an unknown key and invalid values with a message naming the field', async () => {
    const admin = await createUser({ role: 'admin' });
    expect((await authed(admin.token)(request(app).put('/api/admin/settings/nope')).send({})).status).toBe(404);
    const badRate = await authed(admin.token)(request(app).put('/api/admin/settings/loyalty')).send({ enabled: true, afterDeliveredOrders: 3, discountPercent: 90 });
    expect(badRate.status).toBe(400);
    expect(badRate.body.message).toMatch(/Discount/);
    const badGstin = await authed(admin.token)(request(app).put('/api/admin/settings/seller')).send({ gstin: '12345' });
    expect(badGstin.status).toBe(400);
    const badState = await authed(admin.token)(request(app).put('/api/admin/settings/seller')).send({ stateCode: 'UP' });
    expect(badState.status).toBe(400);
  });

  it('normalises a valid GSTIN to upper case', async () => {
    const admin = await createUser({ role: 'admin' });
    await reset('seller');
    const res = await authed(admin.token)(request(app).put('/api/admin/settings/seller')).send({ legalName: 'SNE Traders', gstin: '09abcde1234f1z5', address: 'Noida', stateCode: '09' });
    expect(res.status).toBe(200);
    expect(res.body.value.gstin).toBe('09ABCDE1234F1Z5');
    await reset('seller');
  });

  it('public settings never expose seller details or retention rules, and reduce legal text to published flags', async () => {
    const admin = await createUser({ role: 'admin' });
    await authed(admin.token)(request(app).put('/api/admin/settings/seller')).send({ legalName: 'Secret Co', gstin: '09ABCDE1234F1Z5', address: 'x', stateCode: '09' });
    await authed(admin.token)(request(app).put('/api/admin/settings/legal')).send({ terms: 'Long terms text', privacy: '' });

    const res = await request(app).get('/api/settings/public');
    expect(res.status).toBe(200);
    expect(res.body.seller).toBeUndefined();
    expect(res.body.retention).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('Secret Co');
    expect(res.body.legal).toEqual({ terms: true, privacy: false });
    expect(res.body.freight).toBeDefined();
    await reset('seller'); await reset('legal');
  });

  it('serves a published legal document to anyone and 404s unknown documents', async () => {
    const admin = await createUser({ role: 'admin' });
    await authed(admin.token)(request(app).put('/api/admin/settings/legal')).send({ terms: 'Our terms.', privacy: '' });
    const terms = await request(app).get('/api/settings/legal/terms');
    expect(terms.body.text).toBe('Our terms.');
    expect((await request(app).get('/api/settings/legal/privacy')).body.text).toBe('');
    expect((await request(app).get('/api/settings/legal/other')).status).toBe(404);
    await reset('legal');
  });
});
