import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { Order, OrderCharge, Invoice } from '../models/index.js';
import { computeCharges, applyCharges } from '../utils/charges.js';

// Freight and loyalty are global owner settings. Other test files create
// orders concurrently in the same database, so these tests must NOT write the
// real settings rows; the settings reader is overridden for this file's
// worker only.
const overrides = vi.hoisted(() => ({}));
vi.mock('../utils/settings.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    getSetting: async (key) => (overrides[key] ? { ...real.defaultsFor(key), ...overrides[key] } : real.getSetting(key)),
  };
});

const createdRazorpay = [];
vi.mock('../config/razorpay.js', () => ({
  default: () => ({
    orders: {
      create: async (params) => { createdRazorpay.push(params); return { id: `order_mock_${params.receipt}`, amount: params.amount, amount_paid: 0, amount_due: params.amount }; },
      fetch: async (id) => ({ id, amount: 0, amount_paid: 0, amount_due: 0 })
    },
    payments: { refund: async () => ({}) }
  })
}));

beforeEach(() => { for (const k of Object.keys(overrides)) delete overrides[k]; createdRazorpay.length = 0; });

const FREIGHT = (over = {}) => ({ enabled: true, flatAmount: 150, freeAboveSubtotal: null, ...over });
const LOYALTY = (over = {}) => ({ enabled: true, afterDeliveredOrders: 2, discountPercent: 10, ...over });

const place = async (customer, { price = 1000, qty = 1, gst = false, items } = {}) => {
  const product = await seedProduct({ price });
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`).send({
    orderType: 'now',
    items: items || [{ type: 'product', productId: product.id, qty }],
    ...(gst ? { applyGst: true, gstNumber: '09ABCDE1234F1Z5' } : {})
  });
  return res.body;
};

const deliveredHistory = async (customer, n) => {
  for (let i = 0; i < n; i += 1) {
    await Order.create({ userId: customer.id, orderType: 'now', total: 100, status: 'Delivered' });
  }
};

describe('SNE-TC-1550: charge rules (pure)', () => {
  it('computes freight: off, flat, and free above a threshold; none for an empty subtotal', () => {
    const off = { enabled: false, flatAmount: 150, freeAboveSubtotal: null };
    expect(computeCharges({ subtotal: 1000, freight: off, loyalty: { enabled: false }, deliveredCount: 0 }).freight).toBe(0);
    expect(computeCharges({ subtotal: 1000, freight: FREIGHT(), loyalty: { enabled: false }, deliveredCount: 0 }).freight).toBe(150);
    expect(computeCharges({ subtotal: 5000, freight: FREIGHT({ freeAboveSubtotal: 5000 }), loyalty: { enabled: false }, deliveredCount: 0 }).freight).toBe(0);
    expect(computeCharges({ subtotal: 4999, freight: FREIGHT({ freeAboveSubtotal: 5000 }), loyalty: { enabled: false }, deliveredCount: 0 }).freight).toBe(150);
    expect(computeCharges({ subtotal: 0, freight: FREIGHT(), loyalty: { enabled: false }, deliveredCount: 0 }).freight).toBe(0);
  });

  it('applies the discount only once enough delivered orders exist', () => {
    const base = { subtotal: 1000, freight: { enabled: false }, loyalty: LOYALTY() };
    expect(computeCharges({ ...base, deliveredCount: 1 }).discountPercent).toBe(0);
    expect(computeCharges({ ...base, deliveredCount: 2 }).discountPercent).toBe(10);
    expect(computeCharges({ ...base, deliveredCount: 9, loyalty: { ...LOYALTY(), enabled: false } }).discountPercent).toBe(0);
  });

  it('charges GST on the taxable value (subtotal - discount + freight) and is identical to the old formula with no charges', () => {
    expect(applyCharges(1000, { freight: 0, discountPercent: 0 }, true).total).toBeCloseTo(1180, 10);
    const r = applyCharges(1000, { freight: 100, discountPercent: 10 }, true);
    expect(r).toMatchObject({ discount: 100, freight: 100, taxable: 1000 });
    expect(r.gstAmount).toBeCloseTo(180, 10);
    expect(r.total).toBeCloseTo(1180, 10);
  });
});

describe('SNE-TC-1551: freight and loyalty on real orders (#164, #115)', () => {
  it('changes nothing by default: total is subtotal (+GST), and no charge row is written', async () => {
    const customer = await createUser();
    const order = await place(customer, { price: 1000, gst: true });
    expect(order.total).toBeCloseTo(1180, 6);
    expect(await OrderCharge.count({ where: { orderId: order.id } })).toBe(0);
  });

  it('adds flat freight, taxed with the goods when GST applies, and freezes it on the order', async () => {
    overrides.freight = FREIGHT();
    const customer = await createUser();
    const plain = await place(customer, { price: 1000 });
    expect(plain.total).toBe(1150);
    const gst = await place(customer, { price: 1000, gst: true });
    expect(gst.total).toBeCloseTo((1000 + 150) * 1.18, 6);
    expect((await OrderCharge.findByPk(gst.id)).freight).toBe(150);

    // A later change to the owner's settings never rewrites an order already placed.
    overrides.freight = FREIGHT({ flatAmount: 999 });
    const fetched = await authed(customer.token)(request(app).get(`/api/orders/${gst.id}`));
    expect(fetched.body.total).toBeCloseTo((1000 + 150) * 1.18, 6);
    expect(fetched.body.charges.freight).toBe(150);
  });

  it('gives free freight at or above the threshold', async () => {
    overrides.freight = FREIGHT({ freeAboveSubtotal: 2000 });
    const customer = await createUser();
    expect((await place(customer, { price: 2000 })).total).toBe(2000);
    expect((await place(customer, { price: 1999 })).total).toBe(2149);
  });

  it('gives the repeat-customer discount only to a customer with enough delivered orders', async () => {
    overrides.loyalty = LOYALTY();
    const newbie = await createUser();
    expect((await place(newbie, { price: 1000 })).total).toBe(1000);

    const regular = await createUser();
    await deliveredHistory(regular, 2);
    const order = await place(regular, { price: 1000 });
    expect(order.total).toBe(900);
    expect((await OrderCharge.findByPk(order.id)).discountPercent).toBe(10);
  });

  it('combines discount and freight, with GST on the taxable value', async () => {
    overrides.loyalty = LOYALTY();
    overrides.freight = FREIGHT({ flatAmount: 100 });
    const regular = await createUser();
    await deliveredHistory(regular, 2);
    const order = await place(regular, { price: 1000, gst: true });
    expect(order.gstAmount).toBeCloseTo(180, 6);
    expect(order.total).toBeCloseTo(1180, 6);
  });

  it('charges exactly the frozen total through every payment path (pay and Razorpay)', async () => {
    overrides.freight = FREIGHT();
    const customer = await createUser();
    const order = await place(customer, { price: 1000 });

    const rz = await authed(customer.token)(request(app).post(`/api/orders/${order.id}/razorpay/create`)).send({ paymentMethod: 'pay_now' });
    expect(rz.status).toBe(200);
    expect(createdRazorpay.at(-1).amount).toBe(115000);

    const paid = await authed(customer.token)(request(app).post(`/api/orders/${order.id}/pay`)).send({ paymentMethod: 'pay_now' });
    expect(paid.status).toBe(200);
    expect(paid.body.advance).toBe(1150);
    expect(paid.body.paymentStatus).toBe('Paid');
  });

  it('keeps freight and the percent discount when a quotation is accepted and the subtotal changes', async () => {
    overrides.freight = FREIGHT();
    overrides.loyalty = LOYALTY();
    const admin = await createUser({ role: 'admin' });
    const regular = await createUser();
    await deliveredHistory(regular, 2);
    const product = await seedProduct({ price: 1000 });
    const placed = (await request(app).post('/api/orders').set('Authorization', `Bearer ${regular.token}`).send({
      orderType: 'later', items: [{ type: 'product', productId: product.id, qty: 1 }, { type: 'custom', nameEn: 'Special part', qty: 1 }]
    })).body;
    expect(placed.total).toBe(1050);

    const custom = placed.items.find((i) => i.type === 'custom');
    const q = await authed(admin.token)(request(app).post(`/api/orders/${placed.id}/items/${custom.id}/quotations`)).send({ quotedAmount: 1000 });
    await authed(regular.token)(request(app).post(`/api/orders/${placed.id}/items/${custom.id}/quotations/${q.body.quotation.id}/accept`));
    // subtotal 2000, 10% off = 1800, + 150 freight
    expect((await Order.findByPk(placed.id)).total).toBe(1950);
  });

  it('shows what checkout will be charged through the preview endpoint, and rejects a bad subtotal', async () => {
    overrides.freight = FREIGHT();
    overrides.loyalty = LOYALTY();
    const regular = await createUser();
    await deliveredHistory(regular, 2);
    const res = await authed(regular.token)(request(app).get('/api/orders/charges-preview?subtotal=2000'));
    expect(res.body).toEqual({ freight: 150, discountPercent: 10, discount: 200 });
    expect((await authed(regular.token)(request(app).get('/api/orders/charges-preview?subtotal=abc'))).status).toBe(400);
    expect((await request(app).get('/api/orders/charges-preview?subtotal=100')).status).toBe(401);
  });

  it('prints freight and discount as lines on the tax invoice so the lines sum to the taxable value', async () => {
    overrides.freight = FREIGHT({ flatAmount: 100 });
    overrides.loyalty = LOYALTY();
    overrides.seller = { legalName: 'SNE Traders', gstin: '09ABCDE1234F1Z5', address: 'Noida', stateCode: '09', invoicePrefix: 'SNE' };
    {
      const regular = await createUser();
      await deliveredHistory(regular, 2);
      const order = await place(regular, { price: 1000, gst: true });
      await Order.update({ paymentStatus: 'Paid', shippingAddress: { name: 'R', address: 'x', city: 'y', pincode: '1', country: 'IN', stateCode: 'UP' } }, { where: { id: order.id } });
      const inv = await authed(regular.token)(request(app).get(`/api/orders/${order.id}/invoice`));
      expect(inv.status).toBe(201);
      const names = inv.body.lines.map((l) => l.name);
      expect(names).toEqual(expect.arrayContaining(['Freight', 'Repeat-customer discount (10%)']));
      const sum = inv.body.lines.reduce((s, l) => s + l.amount, 0);
      expect(sum).toBeCloseTo(inv.body.tax.taxableValue, 6);
      expect(await Invoice.count({ where: { orderId: order.id } })).toBe(1);
    }
  });
});
