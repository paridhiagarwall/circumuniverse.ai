import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedCategory, seedProduct } from './helpers.js';
import { Subcategory } from '../models/index.js';

describe('SNE-TC-1310: GET /api/products?subcategory=... filters tighter than category (#103)', () => {
  it('only returns products in the given subcategory, not the whole category', async () => {
    const user = await createUser();
    const { category, subcategory } = await seedCategory();
    // A second subcategory under the same category — seedCategory() always
    // creates a fresh category+subcategory pair, so this one is added by hand.
    const otherSubcategory = await Subcategory.create({ slug: `sub2-${Date.now()}`, nameEn: 'Other', nameHi: 'अन्य', categoryId: category.id });

    const inSubcategory = await seedProduct({ categoryId: category.id, subcategoryId: subcategory.id });
    await seedProduct({ categoryId: category.id, subcategoryId: otherSubcategory.id });

    const res = await request(app).get(`/api/products?subcategory=${subcategory.id}`).set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(res.body.products.map((p) => p.id)).toEqual([inSubcategory.id]);
  });

  it('combines with category and keyword filters, same as the existing category filter does', async () => {
    const user = await createUser();
    const { category, subcategory } = await seedCategory();
    const match = await seedProduct({ categoryId: category.id, subcategoryId: subcategory.id, nameEn: 'Ceramic Brake Pad' });
    await seedProduct({ categoryId: category.id, subcategoryId: subcategory.id, nameEn: 'Engine Oil' });

    const res = await request(app)
      .get(`/api/products?subcategory=${subcategory.id}&keyword=brake`)
      .set('Authorization', `Bearer ${user.token}`);
    expect(res.body.products.map((p) => p.id)).toEqual([match.id]);
  });

  it('an unknown subcategory id returns no products, not an error', async () => {
    const user = await createUser();
    await seedProduct();
    const res = await request(app).get('/api/products?subcategory=does-not-exist').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(res.body.products).toEqual([]);
  });
});
