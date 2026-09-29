import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, createUser, seedCategory, authed } from './helpers.js';
import { slugify, uniqueSlug } from '../utils/slug.js';
import { Product } from '../models/index.js';

describe('SNE-TC-1301: slugify strips punctuation and never returns empty', () => {
  it.each([
    ['Brake Pads (Front)', 'brake-pads-front'],
    ['  Extra   Spaces  ', 'extra-spaces'],
    ['A/C Compressor!', 'ac-compressor'],
    ['100% Synthetic Oil', '100-synthetic-oil'],
  ])('%s -> %s', (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it('a name with no Latin characters falls back to a non-empty slug', () => {
    const slug = slugify('ब्रेक पैड');
    expect(slug).not.toBe('');
    expect(slug).toMatch(/^item-[a-z0-9]+$/);
  });
});

describe('SNE-TC-1302: creating two same-named products/categories no longer 500s', () => {
  it('two products with the same name get different slugs instead of a unique-constraint 500', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const body = { nameEn: 'Brake Pad', nameHi: 'ब्रेक पैड', categoryId: category.id, subcategoryId: subcategory.id, price: 500 };

    const first = await authed(admin.token)(request(app).post('/api/products')).send(body);
    const second = await authed(admin.token)(request(app).post('/api/products')).send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.slug).toBe('brake-pad');
    expect(second.body.slug).toBe('brake-pad-2');
    expect(second.body.slug).not.toBe(first.body.slug);
  });

  it('a third collision keeps incrementing', async () => {
    const admin = await createUser({ role: 'admin' });
    const { category, subcategory } = await seedCategory();
    const body = { nameEn: 'Same Name', nameHi: 'नाम', categoryId: category.id, subcategoryId: subcategory.id, price: 100 };

    const slugs = [];
    for (let i = 0; i < 3; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const res = await authed(admin.token)(request(app).post('/api/products')).send(body);
      slugs.push(res.body.slug);
    }
    expect(slugs).toEqual(['same-name', 'same-name-2', 'same-name-3']);
  });

  it('two categories with the same name get different slugs', async () => {
    const admin = await createUser({ role: 'admin' });
    const body = { nameEn: 'Lubricants', nameHi: 'स्नेहक' };

    const first = await authed(admin.token)(request(app).post('/api/categories')).send(body);
    const second = await authed(admin.token)(request(app).post('/api/categories')).send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.slug).toBe(`${first.body.slug}-2`);
  });

  it('renaming a category to its own current name does not collide with itself', async () => {
    const admin = await createUser({ role: 'admin' });
    const created = await authed(admin.token)(request(app).post('/api/categories')).send({ nameEn: 'Filters', nameHi: 'फ़िल्टर' });
    const updated = await authed(admin.token)(request(app).put(`/api/categories/${created.body.id}`)).send({ nameEn: 'Filters', nameHi: 'फ़िल्टर अपडेट' });
    expect(updated.status).toBe(200);
    expect(updated.body.slug).toBe(created.body.slug);
  });
});

describe('SNE-TC-1303: uniqueSlug() unit behaviour', () => {
  it('excludeId lets a row keep its own slug on update', async () => {
    const { category, subcategory } = await seedCategory();
    const p = await Product.create({ slug: 'widget', nameEn: 'Widget', nameHi: 'विजेट', categoryId: category.id, subcategoryId: subcategory.id, price: 10 });
    expect(await uniqueSlug(Product, 'Widget', p.id)).toBe('widget');
    expect(await uniqueSlug(Product, 'Widget')).toBe('widget-2');
  });
});
