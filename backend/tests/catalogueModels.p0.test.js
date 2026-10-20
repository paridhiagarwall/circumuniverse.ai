import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app, createTenant, createUserIn, authed, STRONG_PASSWORD, getLastOtp } from './helpers.js';
import { Category, Subcategory, Product, ProductAttributeDefinition, ProductAttributeValue, Supplier, SupplierProduct, CustomerProfile, AdminAuditLog } from '../models/index.js';

let n = 0;
const uniq = () => `${Date.now()}${n++}`;
const call = (method, who, url, body) => authed(who.token)(request(app)[method](url)).send(body);

const workspace = async () => {
  const t = await createTenant();
  const owner = await createUserIn(t.id, { role: 'owner' });
  const inventory = await createUserIn(t.id, { role: 'inventory' });
  const sales = await createUserIn(t.id, { role: 'sales' });
  const finance = await createUserIn(t.id, { role: 'finance' });
  const viewer = await createUserIn(t.id, { role: 'viewer' });
  const customer = await createUserIn(t.id, { role: 'customer' });
  const cat = await Category.create({ slug: `c-${uniq()}`, nameEn: 'C', nameHi: 'सी', tenantId: t.id });
  const sub = await Subcategory.create({ slug: `s-${uniq()}`, nameEn: 'S', nameHi: 'एस', categoryId: cat.id, tenantId: t.id });
  const base = { nameEn: 'Part', nameHi: 'पार्ट', price: 100, categoryId: cat.id, subcategoryId: sub.id };
  return { t, owner, inventory, sales, finance, viewer, customer, cat, sub, base };
};

describe('configurable product fields (attributes)', () => {
  let W; let O;
  beforeAll(async () => { W = await workspace(); O = await workspace(); });
  const def = (who, body) => call('post', who, '/api/admin/attributes', body);

  it('only people who manage fields may define them; validates key, type and options', async () => {
    expect((await def(W.sales, { key: 'brand_line', labelEn: 'Brand line' })).status).toBe(403);
    expect((await def(W.customer, { key: 'brand_line', labelEn: 'Brand line' })).status).toBe(403);
    for (const bad of [{}, { key: 'Bad Key', labelEn: 'x1' }, { key: 'k', labelEn: 'Short key' }, { key: 'ok_key', labelEn: '' }, { key: 'ok_key', labelEn: 'Ok', type: 'blob' },
      { key: 'ok_key', labelEn: 'Ok', type: 'select' }, { key: 'ok_key', labelEn: 'Ok', type: 'select', options: [] }, { key: 'ok_key', labelEn: 'Ok', required: 'yes' }, { key: 'ok_key', labelEn: 'Ok', sortOrder: -1 }]) {
      expect((await def(W.inventory, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const ok = await def(W.inventory, { key: 'grade', labelEn: 'Grade', type: 'select', options: ['A', 'B', 'B', 'C'], required: false });
    expect(ok.status).toBe(201);
    expect(ok.body.options).toEqual(['A', 'B', 'C']);
    expect((await def(W.inventory, { key: 'grade', labelEn: 'Again' })).status).toBe(409);
  });

  it('the key cannot change; other fields can; a choice field must keep options', async () => {
    const created = (await def(W.owner, { key: 'voltage', labelEn: 'Voltage', type: 'number' })).body;
    expect((await call('put', W.owner, `/api/admin/attributes/${created.id}`, { key: 'volts' })).status).toBe(400);
    const renamed = await call('put', W.owner, `/api/admin/attributes/${created.id}`, { labelEn: 'Rated voltage', labelHi: 'वोल्टेज', visible: false });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({ labelEn: 'Rated voltage', visible: false, key: 'voltage' });
    expect((await call('put', W.owner, `/api/admin/attributes/${created.id}`, { type: 'select' })).status).toBe(400);
    expect((await call('put', W.owner, '/api/admin/attributes/none', { labelEn: 'Nope' })).status).toBe(404);
  });

  it('a product stores values for the workspace fields, validated by type, options and required', async () => {
    await def(W.owner, { key: 'material', labelEn: 'Material', type: 'select', options: ['Steel', 'Brass'], required: true });
    await def(W.owner, { key: 'weight', labelEn: 'Weight kg', type: 'number' });
    const create = (attributes, extra = {}) => call('post', W.inventory, '/api/products', { ...W.base, nameEn: `P ${uniq()}`, attributes, ...extra });
    expect((await create({})).status).toBe(400);                                          // required missing
    expect((await create({ material: 'Wood' })).status).toBe(400);                        // not an option
    expect((await create({ material: 'Steel', weight: 'heavy' })).status).toBe(400);      // not a number
    expect((await create({ material: 'Steel', nope: 'x' })).status).toBe(400);            // unknown field
    expect((await create({ material: 'Steel', weight: '1'.repeat(300) })).status).toBe(400);
    const ok = await create({ material: 'Steel', weight: 2.5 });
    expect(ok.status).toBe(201);
    expect(ok.body.attributes.map((a) => [a.key, a.value])).toEqual(expect.arrayContaining([['material', 'Steel'], ['weight', '2.5']]));
    expect(await Product.count({ where: { tenantId: W.t.id, nameEn: { $like: 'x' } } }).catch(() => 0)).toBe(0);
  });

  it('a failed attribute check creates no product at all', async () => {
    const before = await Product.count({ where: { tenantId: W.t.id } });
    const res = await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Atomic ${uniq()}`, attributes: { material: 'Wood' } });
    expect(res.status).toBe(400);
    expect(await Product.count({ where: { tenantId: W.t.id } })).toBe(before);
  });

  it('values show on the product page and list, hidden fields do not, and updates can change or clear them', async () => {
    const p = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Shown ${uniq()}`, attributes: { material: 'Brass', weight: 4 } })).body;
    await ProductAttributeDefinition.update({ visible: false }, { where: { tenantId: W.t.id, key: 'weight' } });
    const detail = await call('get', W.customer, `/api/products/${p.id}`);
    expect(detail.body.attributes.map((a) => a.key)).toEqual(['material']);
    const list = await call('get', W.customer, '/api/products?pageSize=100');
    expect(list.body.products.find((x) => x.id === p.id).attributes.map((a) => a.key)).toEqual(['material']);
    await ProductAttributeDefinition.update({ visible: true }, { where: { tenantId: W.t.id, key: 'weight' } });
    expect((await call('put', W.inventory, `/api/products/${p.id}`, { attributes: { material: 'Steel' } })).status).toBe(200);
    expect((await call('put', W.inventory, `/api/products/${p.id}`, { attributes: { weight: null } })).status).toBe(200);
    expect((await call('put', W.inventory, `/api/products/${p.id}`, { attributes: { material: null } })).status).toBe(400); // required
    const after = (await call('get', W.customer, `/api/products/${p.id}`)).body;
    expect(after.attributes.map((a) => [a.key, a.value])).toEqual([['material', 'Steel']]);
  });

  it('filters the catalogue by a workspace field, case-insensitively', async () => {
    const a = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Filter A ${uniq()}`, attributes: { material: 'Steel' } })).body;
    const b = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Filter B ${uniq()}`, attributes: { material: 'Brass' } })).body;
    const res = await call('get', W.customer, '/api/products?pageSize=100&attr_material=steel');
    const ids = res.body.products.map((p) => p.id);
    expect(ids).toContain(a.id);
    expect(ids).not.toContain(b.id);
    expect((await call('get', W.customer, '/api/products?attr_no_such_field=x')).body.products).toEqual([]);
  });

  it('deleting a field removes its values and says how many products were affected; the public list shows visible fields only', async () => {
    const d = (await def(W.owner, { key: 'temp_field', labelEn: 'Temp field' })).body;
    const p = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Del ${uniq()}`, attributes: { material: 'Steel', temp_field: 'x' } })).body;
    const del = await call('delete', W.owner, `/api/admin/attributes/${d.id}`);
    expect(del.status).toBe(200);
    expect(del.body.productsAffected).toBe(1);
    expect(await ProductAttributeValue.count({ where: { productId: p.id, definitionId: d.id } })).toBe(0);
    const publicList = await call('get', W.customer, '/api/attributes');
    expect(publicList.body.map((x) => x.key)).not.toContain('temp_field');
    expect(publicList.body.map((x) => x.key)).not.toContain('voltage'); // hidden earlier
  });

  it('seeds from an industry template without touching existing fields, and is repeatable', async () => {
    const first = await call('post', W.owner, '/api/admin/attributes/apply-template', { template: 'automotive' });
    expect(first.body.added).toBe(8);
    const again = await call('post', W.owner, '/api/admin/attributes/apply-template', { template: 'automotive' });
    expect(again.body.added).toBe(0);
    expect((await call('post', W.owner, '/api/admin/attributes/apply-template', { template: 'nope' })).status).toBe(400);
    const keys = (await call('get', W.owner, '/api/admin/attributes')).body.map((d) => d.key);
    expect(keys).toEqual(expect.arrayContaining(['vehicle_make', 'part_number', 'viscosity', 'pack_size']));
  });

  it('new automotive workspaces start with the template fields', async () => {
    const id = uniq();
    const email = `owner_${id}@example.com`;
    const reg = await request(app).post('/api/auth/register').send({ name: 'Owner', email, phone: `4${id.slice(-9).padStart(9, '0')}`, password: STRONG_PASSWORD, accountType: 'business' });
    await authed(reg.body.token)(request(app).post('/api/auth/verify')).send({ otp: getLastOtp(email) });
    const ws = await authed(reg.body.token)(request(app).post('/api/workspaces')).send({ name: 'Auto Spares Co', industryTemplate: 'automotive' });
    expect(ws.status).toBe(201);
    const defs = await ProductAttributeDefinition.findAll({ where: { tenantId: ws.body.workspace.id } });
    expect(defs.length).toBe(8);
    const general = await authed((await request(app).post('/api/auth/register').send({ name: 'O2', email: `o2_${id}@example.com`, phone: `3${id.slice(-9).padStart(9, '0')}`, password: STRONG_PASSWORD, accountType: 'business' })).body.token)(request(app).get('/api/auth/me'));
    expect(general.status).toBe(200);
  });

  it("another workspace's fields are invisible and cannot be used or changed", async () => {
    const mine = (await def(W.owner, { key: 'only_mine', labelEn: 'Only mine' })).body;
    expect((await call('get', O.owner, '/api/admin/attributes')).body.map((d) => d.key)).not.toContain('only_mine');
    expect((await call('put', O.owner, `/api/admin/attributes/${mine.id}`, { labelEn: 'Hacked' })).status).toBe(404);
    expect((await call('delete', O.owner, `/api/admin/attributes/${mine.id}`)).status).toBe(404);
    const res = await call('post', O.inventory, '/api/products', { ...O.base, nameEn: `X ${uniq()}`, attributes: { only_mine: 'x' } });
    expect(res.status).toBe(400);
    expect(await ProductAttributeDefinition.count({ where: { id: mine.id } })).toBe(1);
  });
});

describe('product type (service listings)', () => {
  let W;
  beforeAll(async () => { W = await workspace(); });

  it('defaults to product, accepts service, rejects anything else', async () => {
    const asDefault = await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Default ${uniq()}` });
    expect(asDefault.status).toBe(201);
    expect(asDefault.body.type).toBe('product');

    const asService = await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Service ${uniq()}`, type: 'service' });
    expect(asService.status).toBe(201);
    expect(asService.body.type).toBe('service');

    const bad = await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Bad ${uniq()}`, type: 'subscription' });
    expect(bad.status).toBe(400);
  });

  it('can be changed on update, and a bad value is rejected', async () => {
    const p = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Switchable ${uniq()}` })).body;
    expect(p.type).toBe('product');

    const toService = await call('put', W.inventory, `/api/products/${p.id}`, { type: 'service' });
    expect(toService.status).toBe(200);
    expect((await Product.findByPk(p.id)).type).toBe('service');

    expect((await call('put', W.inventory, `/api/products/${p.id}`, { type: 'nope' })).status).toBe(400);
  });
});

describe('suppliers', () => {
  let W; let O;
  beforeAll(async () => { W = await workspace(); O = await workspace(); });

  it('permissions: inventory manages, finance only reads, sales/viewer/customers are refused', async () => {
    const s = (await call('post', W.inventory, '/api/admin/suppliers', { name: 'Bharat Auto Supplies' }));
    expect(s.status).toBe(201);
    expect((await call('post', W.finance, '/api/admin/suppliers', { name: 'Nope Supplies' })).status).toBe(403);
    expect((await call('get', W.finance, '/api/admin/suppliers')).status).toBe(200);
    for (const who of [W.sales, W.viewer, W.customer]) expect((await call('get', who, '/api/admin/suppliers')).status).toBe(403);
  });

  it('validates contact details', async () => {
    for (const bad of [{}, { name: 'x' }, { name: 'Valid Name', email: 'not-an-email' }, { name: 'Valid Name', gstin: 'BAD' }, { name: 'Valid Name', status: 'weird' }]) {
      expect((await call('post', W.owner, '/api/admin/suppliers', bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const ok = await call('post', W.owner, '/api/admin/suppliers', { name: 'Valid Supplier', email: 'sales@supplier.in', gstin: '09abcde1234f1z5', phone: '9876543210' });
    expect(ok.status).toBe(201);
    expect(ok.body.gstin).toBe('09ABCDE1234F1Z5');
  });

  it('links products with a supplier code and cost, lists them, and never exposes cost to customers', async () => {
    const supplier = (await call('post', W.owner, '/api/admin/suppliers', { name: `Link Supplier ${uniq()}` })).body;
    const product = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Linked ${uniq()}` })).body;
    expect((await call('put', W.inventory, `/api/admin/suppliers/${supplier.id}/products/${product.id}`, { supplierSku: 'SUP-1', costPrice: -4 })).status).toBe(400);
    const link = await call('put', W.inventory, `/api/admin/suppliers/${supplier.id}/products/${product.id}`, { supplierSku: 'SUP-1', costPrice: 61.5 });
    expect(link.status).toBe(200);
    const detail = await call('get', W.owner, `/api/admin/suppliers/${supplier.id}`);
    expect(detail.body.products).toEqual([expect.objectContaining({ productId: product.id, supplierSku: 'SUP-1', costPrice: 61.5 })]);
    const pub = JSON.stringify((await call('get', W.customer, `/api/products/${product.id}`)).body);
    expect(pub).not.toContain('SUP-1');
    expect(pub).not.toContain('61.5');
    expect((await call('delete', W.inventory, `/api/admin/suppliers/${supplier.id}/products/${product.id}`)).status).toBe(200);
    expect((await call('delete', W.inventory, `/api/admin/suppliers/${supplier.id}/products/${product.id}`)).status).toBe(404);
  });

  it('deleting a supplier removes its links but not the products', async () => {
    const supplier = (await call('post', W.owner, '/api/admin/suppliers', { name: `Gone Supplier ${uniq()}` })).body;
    const product = (await call('post', W.inventory, '/api/products', { ...W.base, nameEn: `Kept ${uniq()}` })).body;
    await call('put', W.owner, `/api/admin/suppliers/${supplier.id}/products/${product.id}`, { costPrice: 10 });
    expect((await call('delete', W.owner, `/api/admin/suppliers/${supplier.id}`)).status).toBe(200);
    expect(await SupplierProduct.count({ where: { supplierId: supplier.id } })).toBe(0);
    expect(await Product.findByPk(product.id)).not.toBeNull();
  });

  it('is private to its workspace', async () => {
    const supplier = (await call('post', W.owner, '/api/admin/suppliers', { name: `Private Supplier ${uniq()}` })).body;
    const theirProduct = (await call('post', O.inventory, '/api/products', { ...O.base, nameEn: `Theirs ${uniq()}` })).body;
    expect((await call('get', O.owner, `/api/admin/suppliers/${supplier.id}`)).status).toBe(404);
    expect((await call('put', O.owner, `/api/admin/suppliers/${supplier.id}`, { name: 'Hijacked' })).status).toBe(404);
    expect((await call('delete', O.owner, `/api/admin/suppliers/${supplier.id}`)).status).toBe(404);
    expect((await call('get', O.owner, '/api/admin/suppliers')).body.suppliers.map((s) => s.id)).not.toContain(supplier.id);
    expect((await call('put', W.owner, `/api/admin/suppliers/${supplier.id}/products/${theirProduct.id}`, { costPrice: 1 })).status).toBe(404);
    expect(await Supplier.count({ where: { id: supplier.id, name: 'Hijacked' } })).toBe(0);
  });

  it('search and status filters work, and changes are audited', async () => {
    const name = `Searchable ${uniq()}`;
    const s = (await call('post', W.owner, '/api/admin/suppliers', { name })).body;
    await call('put', W.owner, `/api/admin/suppliers/${s.id}`, { status: 'inactive' });
    expect((await call('get', W.owner, `/api/admin/suppliers?search=${encodeURIComponent(name)}`)).body.suppliers.length).toBe(1);
    expect((await call('get', W.owner, `/api/admin/suppliers?search=${encodeURIComponent(name)}&status=active`)).body.suppliers.length).toBe(0);
    expect(await AdminAuditLog.count({ where: { tenantId: W.t.id, action: 'update_supplier', targetId: s.id } })).toBe(1);
  });
});

describe('customer profiles', () => {
  let W; let O;
  beforeAll(async () => { W = await workspace(); O = await workspace(); });

  it('stores payment terms, credit limit and notes, and shows them on the customer detail', async () => {
    expect((await call('get', W.sales, `/api/admin/customers/${W.customer.id}/profile`)).body).toEqual({ paymentTermsDays: null, creditLimit: null, notes: '', groupId: null });
    const save = await call('put', W.sales, `/api/admin/customers/${W.customer.id}/profile`, { paymentTermsDays: 30, creditLimit: 250000, notes: ' Pays on the 5th ' });
    expect(save.status).toBe(200);
    expect(await CustomerProfile.count({ where: { userId: W.customer.id, tenantId: W.t.id } })).toBe(1);
    const detail = await call('get', W.owner, `/api/admin/customers/${W.customer.id}`);
    expect(detail.body.profile).toEqual({ paymentTermsDays: 30, creditLimit: 250000, notes: 'Pays on the 5th', groupId: null });
    // partial update keeps the rest
    await call('put', W.finance, `/api/admin/customers/${W.customer.id}/profile`, { creditLimit: null });
    expect((await call('get', W.owner, `/api/admin/customers/${W.customer.id}/profile`)).body).toEqual({ paymentTermsDays: 30, creditLimit: null, notes: 'Pays on the 5th', groupId: null });
  });

  it('validates values and refuses people who may only read', async () => {
    const url = `/api/admin/customers/${W.customer.id}/profile`;
    for (const bad of [{}, { paymentTermsDays: -1 }, { paymentTermsDays: 1.5 }, { paymentTermsDays: 400 }, { creditLimit: -5 }, { creditLimit: 'lots' }, { notes: 'x'.repeat(2001) }, { notes: 5 }]) {
      expect((await call('put', W.owner, url, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await call('put', W.viewer, url, { notes: 'hi' })).status).toBe(403);
    expect((await call('get', W.viewer, url)).status).toBe(200);
    expect((await call('get', W.customer, url)).status).toBe(403);
    expect((await call('put', W.inventory, url, { notes: 'hi' })).status).toBe(403);
  });

  it('only works for customers of the same workspace, and is audited', async () => {
    expect((await call('get', O.owner, `/api/admin/customers/${W.customer.id}/profile`)).status).toBe(404);
    expect((await call('put', O.owner, `/api/admin/customers/${W.customer.id}/profile`, { notes: 'x' })).status).toBe(404);
    expect((await call('put', W.owner, `/api/admin/customers/${W.sales.id}/profile`, { notes: 'x' })).status).toBe(404); // staff are not customers
    expect(await AdminAuditLog.count({ where: { tenantId: W.t.id, action: 'update_customer_profile' } })).toBeGreaterThan(0);
  });
});
