import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedProduct } from './helpers.js';
import { Quotation, OrderItem } from '../models/index.js';

const createCustomOrder = async (userToken, { qty = 1 } = {}) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${userToken}`)
    .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'Custom part', qty }] });
  const orderItemId = res.body.items[0].id;
  return { order: res.body, orderItemId };
};

const createPricedItemOrder = async (userToken, product) => {
  const res = await request(app).post('/api/orders').set('Authorization', `Bearer ${userToken}`)
    .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
  return res.body;
};

const quotationsUrl = (orderId, orderItemId) => `/api/orders/${orderId}/items/${orderItemId}/quotations`;

describe('SNE-TC-0571: Cannot create quotation for a non-custom item', () => {
  it('rejects a catalog product item', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const product = await seedProduct();
    const order = await createPricedItemOrder(user.token, product);
    const orderItemId = order.items[0].id;

    const res = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 100 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/only custom/i);
  });
});

describe('SNE-TC-0572: Reject quotedAmount of zero or negative', () => {
  it('rejects 0 and negative amounts', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);

    const zero = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 0 });
    const neg = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: -50 });
    expect(zero.status).toBe(400);
    expect(neg.status).toBe(400);
  });
});

describe('SNE-TC-0573: Non-admin cannot create a quotation', () => {
  it('rejects the order owner acting as admin', async () => {
    const user = await createUser();
    const { order, orderItemId } = await createCustomOrder(user.token);
    const res = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${user.token}`).send({ quotedAmount: 100 });
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0574: Cannot requote an item with a confirmed accepted price', () => {
  it('rejects a second quotation after acceptance', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);

    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });
    await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);

    const q2 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 300 });
    expect(q2.status).toBe(400);
    expect(q2.body.message).toMatch(/cannot be requoted/i);
  });
});

describe('SNE-TC-0576: Revising a quotation supersedes the previous one', () => {
  it('marks v1 Superseded and creates v2', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);

    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });
    const q2 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 250 });

    expect(q2.body.quotation.version).toBe(2);
    expect(q2.body.quotation.previousQuotationId).toBe(q1.body.quotation.id);

    const v1 = await Quotation.findByPk(q1.body.quotation.id);
    expect(v1.status).toBe('Superseded');
  });
});

describe('SNE-TC-0578: Stale Provided quotation lazily expires', () => {
  it('flips to Expired when read after expiresAt', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });

    await Quotation.update(
      { expiresAt: new Date(Date.now() - 1000) },
      { where: { id: q1.body.quotation.id } }
    );

    const list = await request(app).get(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`);
    const found = list.body.find(q => q.id === q1.body.quotation.id);
    expect(found.status).toBe('Expired');
  });
});

describe('SNE-TC-0579: Expiry sweep runs before accept', () => {
  it('rejects accept on a quotation that just lazily expired', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });

    await Quotation.update(
      { expiresAt: new Date(Date.now() - 1000) },
      { where: { id: q1.body.quotation.id } }
    );

    const accept = await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(accept.status).toBe(400);
    expect(accept.body.message).toMatch(/expired/i);
  });
});

describe('SNE-TC-0580: Only order owner can accept, not admin', () => {
  it('rejects admin acting on a customer order', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });

    const res = await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0581: Cannot accept an already-resolved quotation', () => {
  it('rejects accepting a Rejected quotation', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });
    await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/reject`)
      .set('Authorization', `Bearer ${user.token}`);

    const res = await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0582: Accepting a quotation locks the OrderItem price', () => {
  it('sets OrderItem.price to quotedAmount', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 777 });
    await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);

    const item = await OrderItem.findByPk(orderItemId);
    expect(item.price).toBe(777);
  });
});

describe('SNE-TC-0583/0584: Accepting recomputes totals and resolves Pending Quotation', () => {
  it('recomputes total/gst and flips paymentStatus to Payment Due when all items resolved', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token, { qty: 2 });
    expect(order.paymentStatus).toBe('Pending Quotation');

    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 100 });
    const accept = await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);

    expect(accept.status).toBe(200);
    expect(accept.body.order.total).toBe(200); // price 100 * qty 2
    expect(accept.body.order.paymentStatus).toBe('Payment Due');
  });
});

describe('SNE-TC-0586: Only order owner can reject, not admin', () => {
  it('rejects admin acting on a customer order', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });

    const res = await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/reject`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0587: Cannot reject an already-resolved quotation', () => {
  it('rejects rejecting an already-Accepted quotation', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    const q1 = await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });
    await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/accept`)
      .set('Authorization', `Bearer ${user.token}`);

    const res = await request(app).post(`${quotationsUrl(order.id, orderItemId)}/${q1.body.quotation.id}/reject`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0591: Unrelated user cannot list quotations', () => {
  it('rejects a non-owner, non-admin', async () => {
    const user = await createUser();
    const stranger = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });

    const res = await request(app).get(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(res.status).toBe(403);
  });
});

describe('SNE-TC-0593: DB unique constraint blocks duplicate (orderItemId, version)', () => {
  it('rejects a direct duplicate-version insert', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const { order, orderItemId } = await createCustomOrder(user.token);
    await request(app).post(quotationsUrl(order.id, orderItemId))
      .set('Authorization', `Bearer ${admin.token}`).send({ quotedAmount: 200 });

    await expect(Quotation.create({
      orderId: order.id,
      orderItemId,
      version: 1, // duplicate of the quotation just created above
      quotedAmount: 999,
      quotedByUserId: admin.id,
      expiresAt: new Date(Date.now() + 86400000)
    })).rejects.toThrow();
  });
});
