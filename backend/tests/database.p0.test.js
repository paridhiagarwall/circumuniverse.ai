import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createUser, seedProduct, seedCategory } from './helpers.js';
import { User, Quotation, Order, OrderItem, Product, Subcategory } from '../models/index.js';
import { app } from './helpers.js';

describe('SNE-TC-0658: User.phone UNIQUE constraint enforced at DB level', () => {
  it('rejects a direct duplicate-phone insert', async () => {
    const phone = `9${Date.now().toString().slice(-9)}`;
    await User.create({ name: 'A', phone, email: `a_${Date.now()}@x.com`, password: 'hash' });
    await expect(User.create({ name: 'B', phone, email: `b_${Date.now()}@x.com`, password: 'hash' }))
      .rejects.toThrow();
  });
});

describe('SNE-TC-0659: User.email UNIQUE constraint enforced at DB level', () => {
  it('rejects a direct duplicate-email insert', async () => {
    const email = `dup_${Date.now()}@x.com`;
    await User.create({ name: 'A', phone: `9${Date.now().toString().slice(-9)}`, email, password: 'hash' });
    await expect(User.create({ name: 'B', phone: `8${Date.now().toString().slice(-9)}`, email, password: 'hash' }))
      .rejects.toThrow();
  });
});

describe('SNE-TC-0661: Quotation UNIQUE(orderItemId, version) enforced', () => {
  it('rejects duplicate version rows for the same item', async () => {
    const user = await createUser();
    const admin = await createUser({ role: 'admin' });
    const orderRes = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'custom', nameEn: 'X', qty: 1 }] });
    const orderItemId = orderRes.body.items[0].id;

    await Quotation.create({
      orderId: orderRes.body.id, orderItemId, version: 1, quotedAmount: 100,
      quotedByUserId: admin.id, expiresAt: new Date(Date.now() + 86400000)
    });
    await expect(Quotation.create({
      orderId: orderRes.body.id, orderItemId, version: 1, quotedAmount: 200,
      quotedByUserId: admin.id, expiresAt: new Date(Date.now() + 86400000)
    })).rejects.toThrow();
  });
});

describe('SNE-TC-0662: Deleting a User cascades to their Orders', () => {
  it('removes Order rows when the owning User is deleted', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });

    await User.destroy({ where: { id: user.id } });
    const stillExists = await Order.findByPk(order.body.id);
    expect(stillExists).toBeNull();
  });
});

describe('SNE-TC-0663: Deleting an Order cascades to its OrderItems', () => {
  it('removes OrderItem rows when the parent Order is deleted', async () => {
    const user = await createUser();
    const product = await seedProduct();
    const order = await request(app).post('/api/orders').set('Authorization', `Bearer ${user.token}`)
      .send({ orderType: 'now', items: [{ type: 'product', productId: product.id, qty: 1 }] });
    const itemId = order.body.items[0].id;

    await Order.destroy({ where: { id: order.body.id } });
    const stillExists = await OrderItem.findByPk(itemId);
    expect(stillExists).toBeNull();
  });
});

describe('SNE-TC-0667: Product/Subcategory require a valid categoryId', () => {
  it('rejects a Product insert with a nonexistent categoryId (FK violation)', async () => {
    const { subcategory } = await seedCategory();
    await expect(Product.create({
      slug: `bad-${Date.now()}`, nameEn: 'X', nameHi: 'Y',
      categoryId: 'does-not-exist', subcategoryId: subcategory.id, price: 10
    })).rejects.toThrow();
  });

  it('rejects a Product insert with categoryId=null (NOT NULL violation)', async () => {
    const { subcategory } = await seedCategory();
    await expect(Product.create({
      slug: `bad2-${Date.now()}`, nameEn: 'X', nameHi: 'Y',
      categoryId: null, subcategoryId: subcategory.id, price: 10
    })).rejects.toThrow();
  });
});
