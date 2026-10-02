import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order, AppSetting, Invoice } from '../models/index.js';
import { buyerStateCode, splitTax, financialYear } from '../utils/gst.js';

const SELLER = { legalName: 'SNE Traders', gstin: '09ABCDE1234F1Z5', address: 'Sector 62, Noida', stateCode: '09', invoicePrefix: 'SNE' };
let prevSeller;

beforeAll(async () => { prevSeller = await AppSetting.findByPk('seller'); });
afterAll(async () => { await AppSetting.destroy({ where: { key: 'seller' } }); if (prevSeller) await AppSetting.create(prevSeller.toJSON()); });

const setSeller = (value) => AppSetting.upsert({ key: 'seller', value });

const paidOrder = async ({ gst = true, state = 'UP', gstNumber = null } = {}) => {
  const customer = await createUser();
  const product = await seedProduct({ price: 1000 });
  const placed = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
    .send({ orderType: 'later', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
  await Order.update({
    paymentStatus: 'Paid', total: gst ? 1180 : 1000, gstAmount: gst ? 180 : 0, gstNumber,
    shippingAddress: { name: 'Ravi', address: 'Plot 5', city: 'Noida', pincode: '201309', country: 'IN', stateCode: state }
  }, { where: { id: placed.id } });
  return { customer, order: placed };
};

describe('SNE-TC-1520: GST helpers (#91)', () => {
  it('splits intra-state into CGST+SGST (summing exactly) and inter-state into IGST', () => {
    expect(splitTax({ sellerState: '09', buyerState: '09', taxAmount: 180 })).toMatchObject({ cgst: 90, sgst: 90, igst: 0, supply: 'intra' });
    const odd = splitTax({ sellerState: '09', buyerState: '09', taxAmount: 0.05 });
    expect(odd.cgst + odd.sgst).toBeCloseTo(0.05, 10);
    expect(splitTax({ sellerState: '09', buyerState: '07', taxAmount: 180 })).toMatchObject({ cgst: 0, sgst: 0, igst: 180, supply: 'inter' });
    expect(splitTax({ sellerState: '09', buyerState: null, taxAmount: 180 }).supply).toBe('inter');
    expect(splitTax({ sellerState: '09', buyerState: '09', taxAmount: 0 }).supply).toBe('none');
  });

  it('derives place of supply from the buyer GSTIN first, else the delivery state, else null', () => {
    expect(buyerStateCode({ gstNumber: '07AAAAA0000A1Z5', shippingAddress: { country: 'IN', stateCode: 'UP' } })).toBe('07');
    expect(buyerStateCode({ shippingAddress: { country: 'IN', stateCode: 'MH' } })).toBe('27');
    expect(buyerStateCode({ shippingAddress: { country: 'IN', stateCode: 'XX' } })).toBeNull();
    expect(buyerStateCode({ shippingAddress: { country: 'US', stateCode: 'UP' } })).toBeNull();
  });

  it('computes the Indian financial year in IST around the April boundary', () => {
    expect(financialYear(new Date('2026-04-01T00:00:00+05:30'))).toBe('2026-27');
    expect(financialYear(new Date('2026-03-31T23:59:00+05:30'))).toBe('2025-26');
    expect(financialYear(new Date('2027-01-15T10:00:00+05:30'))).toBe('2026-27');
  });
});

describe('SNE-TC-1521: GET /api/orders/:id/invoice (#90, #91, #93)', () => {
  it('refuses to issue until seller details are configured, never printing a wrong GSTIN', async () => {
    await AppSetting.destroy({ where: { key: 'seller' } });
    const { customer, order } = await paidOrder();
    const res = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('seller_not_configured');
    expect(await Invoice.count({ where: { orderId: order.id } })).toBe(0);

    await setSeller({ ...SELLER, gstin: '07ABCDE1234F1Z5' });
    const mismatch = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(mismatch.status).toBe(409);
  });

  it('refuses an unpaid, cancelled or unpriced order', async () => {
    await setSeller(SELLER);
    const { customer, order } = await paidOrder();
    await Order.update({ paymentStatus: 'Payment Due' }, { where: { id: order.id } });
    expect((await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`))).body.code).toBe('not_eligible');
    await Order.update({ paymentStatus: 'Paid', status: 'Cancelled' }, { where: { id: order.id } });
    expect((await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`))).status).toBe(409);
  });

  it('issues a numbered invoice with a same-state CGST/SGST split, and is idempotent', async () => {
    await setSeller(SELLER);
    const { customer, order } = await paidOrder({ state: 'UP' });
    const first = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(first.status).toBe(201);
    expect(first.body.number).toMatch(/^SNE\/\d{4}-\d{2}\/\d{4}$/);
    expect(first.body.number.length).toBeLessThanOrEqual(16);
    expect(first.body.tax).toMatchObject({ taxableValue: 1000, rate: 18, cgst: 90, sgst: 90, igst: 0, total: 1180, supply: 'intra' });
    expect(first.body.seller.gstin).toBe(SELLER.gstin);
    expect(first.body.lines[0]).toMatchObject({ qty: 1, rate: 1000, amount: 1000 });

    const again = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(again.status).toBe(200);
    expect(again.body.number).toBe(first.body.number);
  });

  it('uses IGST for another state, and never changes an issued invoice when settings change later', async () => {
    await setSeller(SELLER);
    const { customer, order } = await paidOrder({ state: 'MH' });
    const inv = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(inv.body.tax).toMatchObject({ cgst: 0, sgst: 0, igst: 180, supply: 'inter' });

    await setSeller({ ...SELLER, legalName: 'Renamed Co' });
    const later = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(later.body.seller.legalName).toBe('SNE Traders');
  });

  it('issues a no-tax invoice for an order without GST', async () => {
    await setSeller(SELLER);
    const { customer, order } = await paidOrder({ gst: false });
    const res = await authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`));
    expect(res.body.tax).toMatchObject({ taxableValue: 1000, rate: 0, cgst: 0, sgst: 0, igst: 0, supply: 'none', total: 1000 });
  });

  it('numbers concurrent issues without gaps or duplicates', async () => {
    await setSeller(SELLER);
    const orders = await Promise.all([paidOrder(), paidOrder(), paidOrder(), paidOrder()]);
    const results = await Promise.all(orders.map(({ customer, order }) =>
      authed(customer.token)(request(app).get(`/api/orders/${order.id}/invoice`))));
    const numbers = results.map((r) => r.body.number);
    expect(new Set(numbers).size).toBe(4);
    const seqs = numbers.map((n) => Number(n.split('/')[2])).sort((a, b) => a - b);
    expect(seqs[3] - seqs[0]).toBe(3);
  });

  it("blocks another customer from someone else's invoice, and lets an admin read it", async () => {
    await setSeller(SELLER);
    const { customer, order } = await paidOrder();
    const stranger = await createUser();
    expect((await authed(stranger.token)(request(app).get(`/api/orders/${order.id}/invoice`))).status).toBe(403);
    const admin = await createUser({ role: 'admin' });
    expect((await authed(admin.token)(request(app).get(`/api/orders/${order.id}/invoice`))).status).toBe(201);
    expect((await authed(customer.token)(request(app).get('/api/orders/nope/invoice'))).status).toBe(404);
  });

  it('prints a product HSN code on the invoice line, captured at issue time', async () => {
    await setSeller(SELLER);
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 1000 });
    expect((await authed(admin.token)(request(app).put(`/api/admin/hsn/${product.id}`)).send({ hsnCode: '8708' })).status).toBe(200);
    const placed = (await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
      .send({ orderType: 'later', items: [{ type: 'product', productId: product.id, qty: 1 }] })).body;
    await Order.update({ paymentStatus: 'Paid' }, { where: { id: placed.id } });
    const inv = await authed(customer.token)(request(app).get(`/api/orders/${placed.id}/invoice`));
    expect(inv.body.lines[0].hsn).toBe('8708');

    await authed(admin.token)(request(app).put(`/api/admin/hsn/${product.id}`)).send({ hsnCode: '8714' });
    const after = await authed(customer.token)(request(app).get(`/api/orders/${placed.id}/invoice`));
    expect(after.body.lines[0].hsn).toBe('8708');
  });
});

describe('SNE-TC-1522: HSN codes (#92)', () => {
  it('is admin-only, validates 4/6/8 digits, and a blank value clears it', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct();
    expect((await authed(user.token)(request(app).put(`/api/admin/hsn/${product.id}`)).send({ hsnCode: '8708' })).status).toBe(403);
    for (const bad of ['87', '87081', 'abcd', '870812345']) {
      expect((await authed(admin.token)(request(app).put(`/api/admin/hsn/${product.id}`)).send({ hsnCode: bad })).status, bad).toBe(400);
    }
    expect((await authed(admin.token)(request(app).put(`/api/admin/hsn/${product.id}`)).send({ hsnCode: '87089900' })).status).toBe(200);
    expect((await authed(admin.token)(request(app).get('/api/admin/hsn'))).body[product.id]).toBe('87089900');
    await authed(admin.token)(request(app).put(`/api/admin/hsn/${product.id}`)).send({ hsnCode: '' });
    expect((await authed(admin.token)(request(app).get('/api/admin/hsn'))).body[product.id]).toBeUndefined();
    expect((await authed(admin.token)(request(app).put('/api/admin/hsn/nope')).send({ hsnCode: '8708' })).status).toBe(404);
  });
});
