import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct, authed } from './helpers.js';
import { ProductPriceTier, OrderItem } from '../models/index.js';
import { effectiveUnitPrice } from '../utils/priceTiers.js';

const created = [];
vi.mock('../config/razorpay.js', () => ({
  default: () => ({ orders: { create: async (p) => { created.push(p); return { id: `order_mock_${p.receipt}`, amount: p.amount, amount_paid: 0, amount_due: p.amount }; }, fetch: async (id) => ({ id }) } })
}));

const setTiers = (admin, productId, tiers) => authed(admin.token)(request(app).put(`/api/admin/price-tiers/${productId}`)).send({ tiers });
const place = (user, productId, qty, extra = {}) =>
  request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`).send({ orderType: 'now', items: [{ type: 'product', productId, qty }], ...extra });

describe('SNE-TC-1590: price break rule (pure)', () => {
  const tiers = [{ minQty: 10, unitPrice: 90 }, { minQty: 50, unitPrice: 80 }];
  it('uses the highest break the quantity reaches, inclusive, else the normal price', () => {
    expect(effectiveUnitPrice(100, tiers, 1)).toBe(100);
    expect(effectiveUnitPrice(100, tiers, 9)).toBe(100);
    expect(effectiveUnitPrice(100, tiers, 10)).toBe(90);
    expect(effectiveUnitPrice(100, tiers, 49)).toBe(90);
    expect(effectiveUnitPrice(100, tiers, 50)).toBe(80);
    expect(effectiveUnitPrice(100, tiers, 5000)).toBe(80);
    expect(effectiveUnitPrice(100, [], 500)).toBe(100);
    expect(effectiveUnitPrice(100, undefined, 500)).toBe(100);
  });
});

describe('SNE-TC-1591: price breaks on real orders (#107)', () => {
  it('changes nothing for a product with no breaks', async () => {
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    const res = await place(customer, product.id, 20);
    expect(res.body.total).toBe(2000);
    expect(res.body.items[0].price).toBe(100);
  });

  it('charges the break price from the break quantity up, and stores the unit price charged', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    expect((await setTiers(admin, product.id, [{ minQty: 10, unitPrice: 90 }, { minQty: 50, unitPrice: 80 }])).status).toBe(200);

    const below = await place(customer, product.id, 9);
    expect(below.body.total).toBe(900);
    const at = await place(customer, product.id, 10);
    expect(at.body.total).toBe(900);
    expect(at.body.items[0].price).toBe(90);
    const top = await place(customer, product.id, 60);
    expect(top.body.total).toBe(4800);
    expect((await OrderItem.findOne({ where: { orderId: top.body.id } })).price).toBe(80);
  });

  it('applies GST on the tiered subtotal, and the payment amount matches the tiered total', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    await setTiers(admin, product.id, [{ minQty: 10, unitPrice: 90 }]);
    const res = await place(customer, product.id, 10, { applyGst: true, gstNumber: '09ABCDE1234F1Z5' });
    expect(res.body.total).toBeCloseTo(900 * 1.18, 6);
    const rz = await authed(customer.token)(request(app).post(`/api/orders/${res.body.id}/razorpay/create`)).send({ paymentMethod: 'pay_now' });
    expect(rz.status).toBe(200);
    expect(created.at(-1).amount).toBe(Math.round(900 * 1.18 * 100));
  });

  it('ignores a client-sent price: the server decides the unit price', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    await setTiers(admin, product.id, [{ minQty: 10, unitPrice: 90 }]);
    const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${customer.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 10, price: 1 }] });
    expect(res.body.total).toBe(900);
  });

  it('shows the same breaks to a guest, and attaches them to cart lines so the cart can reprice as quantity changes', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser();
    const product = await seedProduct({ price: 100 });
    await setTiers(admin, product.id, [{ minQty: 10, unitPrice: 90 }]);

    const pub = await request(app).get(`/api/products/${product.id}/price-tiers`);
    expect(pub.status).toBe(200);
    expect(pub.body.tiers).toEqual([{ minQty: 10, unitPrice: 90 }]);

    await authed(customer.token)(request(app).post('/api/cart')).send({ productId: product.id, type: 'product', nameEn: 'x', nameHi: 'x', price: 100, qty: 2, orderType: 'now' });
    const cart = await authed(customer.token)(request(app).get('/api/cart'));
    expect(cart.body[0].priceTiers).toEqual([{ minQty: 10, unitPrice: 90 }]);
  });
});

describe('SNE-TC-1592: managing price breaks (#107)', () => {
  it('is admin-only and 404s an unknown product', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const product = await seedProduct({ price: 100 });
    expect((await setTiers(user, product.id, [])).status).toBe(403);
    expect((await authed(user.token)(request(app).get('/api/admin/price-tiers'))).status).toBe(403);
    expect((await setTiers(admin, 'nope', [])).status).toBe(404);
  });

  it('rejects breaks that could make buying more cost more, or are not real breaks', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 100 });
    const bad = [
      [{ minQty: 1, unitPrice: 90 }],                                   // starts below 2
      [{ minQty: 10, unitPrice: 100 }],                                 // not cheaper than the normal price
      [{ minQty: 10, unitPrice: 120 }],                                 // dearer than the normal price
      [{ minQty: 10, unitPrice: 0 }],                                   // free
      [{ minQty: 2.5, unitPrice: 90 }],                                 // fractional quantity
      [{ minQty: 10, unitPrice: 90 }, { minQty: 10, unitPrice: 80 }],   // duplicate quantity
      [{ minQty: 10, unitPrice: 80 }, { minQty: 50, unitPrice: 85 }],   // price rises with quantity
      Array.from({ length: 11 }, (_, i) => ({ minQty: 2 + i, unitPrice: 99 - i }))  // too many
    ];
    for (const tiers of bad) expect((await setTiers(admin, product.id, tiers)).status, JSON.stringify(tiers)).toBe(400);
    expect((await setTiers(admin, product.id, 'x')).status).toBe(400);
    expect(await ProductPriceTier.count({ where: { productId: product.id } })).toBe(0);
  });

  it('replaces the whole set, sorts it, lists it for the admin, and an empty list removes the breaks', async () => {
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct({ price: 100 });
    await setTiers(admin, product.id, [{ minQty: 50, unitPrice: 80 }, { minQty: 10, unitPrice: 90 }]);
    let map = (await authed(admin.token)(request(app).get('/api/admin/price-tiers'))).body;
    expect(map[product.id]).toEqual([{ minQty: 10, unitPrice: 90 }, { minQty: 50, unitPrice: 80 }]);
    await setTiers(admin, product.id, [{ minQty: 20, unitPrice: 70 }]);
    map = (await authed(admin.token)(request(app).get('/api/admin/price-tiers'))).body;
    expect(map[product.id]).toEqual([{ minQty: 20, unitPrice: 70 }]);
    await setTiers(admin, product.id, []);
    map = (await authed(admin.token)(request(app).get('/api/admin/price-tiers'))).body;
    expect(map[product.id]).toBeUndefined();
  });
});
