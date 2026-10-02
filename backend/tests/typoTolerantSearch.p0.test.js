import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedCategory, seedProduct } from './helpers.js';

const search = (user, params) => request(app).get(`/api/products?${new URLSearchParams(params)}`).set('Authorization', `Bearer ${user.token}`);

// Tests in this file share a Postgres DB with every other test file, never
// reset between `it` blocks — a product name repeated across tests (or
// across files) would let one test's fuzzy search match another test's
// leftover row instead of its own. Every name below is made unique.
let n = 0;
const uniqueName = (base) => `${base} ${Date.now()}${n++}`;

describe('SNE-TC-1320: typo-tolerant search fallback (#105)', () => {
  it('an exact substring match never engages the fuzzy fallback', async () => {
    const user = await createUser();
    const name = uniqueName('Engine Oil');
    await seedProduct({ nameEn: name });
    const res = await search(user, { keyword: name.split(' ')[0] });
    expect(res.status).toBe(200);
    expect(res.body.fuzzyMatch).toBe(false);
    expect(res.body.products.map((p) => p.nameEn)).toContain(name);
  });

  it('a misspelled keyword finds the product via the fuzzy fallback', async () => {
    const user = await createUser();
    const name = uniqueName('Engine Oil');
    await seedProduct({ nameEn: name });
    const res = await search(user, { keyword: name.replace('Engine', 'Egine').replace('Oil', 'Oyl') });
    expect(res.status).toBe(200);
    expect(res.body.fuzzyMatch).toBe(true);
    expect(res.body.products.map((p) => p.nameEn)).toContain(name);
    expect(res.body.pages).toBe(1);
  });

  it('a closer match is ranked ahead of a looser one', async () => {
    const user = await createUser();
    const suffix = `${Date.now()}${n++}`;
    const padName = `Brake Pad ${suffix}`;
    const fluidName = `Brake Fluid ${suffix}`;
    await seedProduct({ nameEn: padName });
    await seedProduct({ nameEn: fluidName });
    // One letter changed from padName — much closer to it than to fluidName.
    const res = await search(user, { keyword: padName.replace('Pad', 'Pax') });
    expect(res.body.fuzzyMatch).toBe(true);
    expect(res.body.products[0].nameEn).toBe(padName);
  });

  it('respects the category/subcategory filters, same as the exact search does', async () => {
    const user = await createUser();
    const { category, subcategory } = await seedCategory();
    const other = await seedCategory();
    const inCategory = uniqueName('Engine Oil');
    const outOfCategory = uniqueName('Engine Coolant');
    await seedProduct({ categoryId: category.id, subcategoryId: subcategory.id, nameEn: inCategory });
    await seedProduct({ categoryId: other.category.id, subcategoryId: other.subcategory.id, nameEn: outOfCategory });

    const res = await search(user, { keyword: inCategory.replace('Engine', 'Egine').replace('Oil', 'Oyl'), category: category.id });
    expect(res.body.fuzzyMatch).toBe(true);
    expect(res.body.products.map((p) => p.nameEn)).toEqual([inCategory]);
  });

  it('a search with no real match at all (not even a typo) returns an empty, non-fuzzy result', async () => {
    const user = await createUser();
    await seedProduct({ nameEn: uniqueName('Engine Oil') });
    const res = await search(user, { keyword: 'zzqqxxjjvvkk no relation to anything' });
    expect(res.status).toBe(200);
    expect(res.body.fuzzyMatch).toBe(false);
    expect(res.body.products).toEqual([]);
  });

  it('a soft-deleted product is never suggested as a fuzzy match', async () => {
    const admin = await createUser({ role: 'admin' });
    const user = await createUser();
    const name = uniqueName('Engine Oil');
    const product = await seedProduct({ nameEn: name });
    const del = await request(app).delete(`/api/products/${product.id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(del.status).toBe(200);

    const res = await search(user, { keyword: name.replace('Engine', 'Egine').replace('Oil', 'Oyl') });
    expect(res.body.products.map((p) => p.nameEn)).not.toContain(name);
  });

  it('no keyword at all never triggers the fuzzy path', async () => {
    const user = await createUser();
    await seedProduct();
    const res = await search(user, {});
    expect(res.body.fuzzyMatch).toBe(false);
  });
});
