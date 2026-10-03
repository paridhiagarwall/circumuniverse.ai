import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, authed } from './helpers.js';
import { AppSetting, AdminAuditLog } from '../models/index.js';
import { defaultsFor, SETTINGS, validateSetting } from '../utils/settings.js';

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
    // leadTime, not freight/loyalty: those change what other test files' orders
    // cost, and tests share one database.
    const admin = await createUser({ role: 'admin' });
    await reset('leadTime');
    const res = await authed(admin.token)(request(app).put('/api/admin/settings/leadTime')).send({ text: 'Dispatch within 2 business days' });
    expect(res.status).toBe(200);
    const back = await authed(admin.token)(request(app).get('/api/admin/settings'));
    expect(back.body.values.leadTime).toEqual({ text: 'Dispatch within 2 business days' });
    const log = await AdminAuditLog.findOne({ where: { action: 'update_setting', targetId: 'leadTime', adminId: admin.id } });
    expect(log).toBeTruthy();
    await reset('leadTime');
  });

  it('rejects an unknown key and invalid values with a message naming the field', async () => {
    const admin = await createUser({ role: 'admin' });
    expect((await authed(admin.token)(request(app).put('/api/admin/settings/nope')).send({})).status).toBe(404);
    const badRate = await authed(admin.token)(request(app).put('/api/admin/settings/loyalty')).send({ enabled: false, afterDeliveredOrders: 3, discountPercent: 90 });
    expect(badRate.status).toBe(400);
    expect(badRate.body.message).toMatch(/Discount/);
    expect(validateSetting('seller', { gstin: '12345' }).error).toMatch(/GSTIN/);
    expect(validateSetting('seller', { stateCode: 'UP' }).error).toMatch(/State code/);
    expect(validateSetting('seller', { invoicePrefix: 'TOOLONG' }).error).toMatch(/prefix/);
  });

  it('normalises a valid GSTIN and invoice prefix to upper case', () => {
    // Unit-level on purpose: the invoicing tests own the shared "seller" row.
    const { value } = validateSetting('seller', { legalName: 'SNE Traders', gstin: '09abcde1234f1z5', address: 'Noida', stateCode: '09', invoicePrefix: 'sne' });
    expect(value.gstin).toBe('09ABCDE1234F1Z5');
    expect(value.invoicePrefix).toBe('SNE');
  });

  it('public settings never expose seller details or retention rules, and reduce legal text to published flags', async () => {
    const admin = await createUser({ role: 'admin' });
    await authed(admin.token)(request(app).put('/api/admin/settings/retention')).send({ orderRecordYears: 8 });
    await authed(admin.token)(request(app).put('/api/admin/settings/legal')).send({ terms: 'Long terms text', privacy: '' });

    const res = await request(app).get('/api/settings/public');
    expect(res.status).toBe(200);
    expect(res.body.seller).toBeUndefined();
    expect(res.body.retention).toBeUndefined();
    expect(res.body.legal).toEqual({ terms: true, privacy: false });
    expect(res.body.freight).toBeDefined();
    await reset('retention'); await reset('legal');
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
