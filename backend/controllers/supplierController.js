import { Op } from 'sequelize';
import { tenantDb } from '../utils/tenantScope.js';
import { recordAdminAction } from '../utils/auditLog.js';

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN = /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/;

const parse = (body, creating) => {
  const out = {};
  const name = clean(body.name, 150);
  if (creating || body.name !== undefined) {
    if (!name || name.length < 2) return { error: 'name is required' };
    out.name = name;
  }
  for (const [field, max] of [['contactName', 100], ['phone', 30], ['address', 400], ['notes', 2000]]) {
    if (body[field] !== undefined) out[field] = clean(body[field], max) || null;
  }
  if (body.email !== undefined) {
    const email = clean(body.email, 150);
    if (email && !EMAIL.test(email)) return { error: 'email is not valid' };
    out.email = email || null;
  }
  if (body.gstin !== undefined) {
    const gstin = (clean(body.gstin, 15) || '').toUpperCase();
    if (gstin && !GSTIN.test(gstin)) return { error: 'gstin is not valid' };
    out.gstin = gstin || null;
  }
  if (body.status !== undefined) {
    if (!['active', 'inactive'].includes(body.status)) return { error: 'status must be active or inactive' };
    out.status = body.status;
  }
  return { value: out };
};

// @route GET /api/admin/suppliers?search=&status=
export const listSuppliers = async (req, res) => {
  try {
    const where = {};
    const search = (req.query.search || '').trim();
    if (search) where[Op.or] = [{ name: { [Op.iLike]: `%${search}%` } }, { contactName: { [Op.iLike]: `%${search}%` } }, { email: { [Op.iLike]: `%${search}%` } }];
    if (req.query.status) where.status = String(req.query.status);
    res.json({ suppliers: await tenantDb(req.tenantId).Supplier.findAll({ where, order: [['name', 'ASC']], limit: 200 }) });
  } catch (error) {
    console.error('Error listing suppliers:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/admin/suppliers/:id
export const getSupplier = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const supplier = await db.Supplier.findByPk(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });
    const links = await db.SupplierProduct.findAll({ where: { supplierId: supplier.id } });
    const products = await db.Product.findAll({ where: { id: links.map((l) => l.productId) }, attributes: ['id', 'nameEn', 'sku'] });
    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    res.json({
      supplier,
      products: links.map((l) => ({ productId: l.productId, nameEn: byId[l.productId]?.nameEn, sku: byId[l.productId]?.sku, supplierSku: l.supplierSku, costPrice: l.costPrice })),
    });
  } catch (error) {
    console.error('Error loading supplier:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/admin/suppliers
export const createSupplier = async (req, res) => {
  try {
    const { value, error } = parse(req.body || {}, true);
    if (error) return res.status(400).json({ message: error });
    const created = await tenantDb(req.tenantId).Supplier.create(value);
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'create_supplier', targetType: 'Supplier', targetId: created.id, details: { name: created.name } });
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating supplier:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/suppliers/:id
export const updateSupplier = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const supplier = await db.Supplier.findByPk(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });
    const { value, error } = parse(req.body || {}, false);
    if (error) return res.status(400).json({ message: error });
    await supplier.update({ ...value, updatedAt: new Date() });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'update_supplier', targetType: 'Supplier', targetId: supplier.id, details: { fields: Object.keys(value) } });
    res.json(supplier);
  } catch (error) {
    console.error('Error updating supplier:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/admin/suppliers/:id
export const deleteSupplier = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const supplier = await db.Supplier.findByPk(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'delete_supplier', targetType: 'Supplier', targetId: supplier.id, details: { name: supplier.name } });
    await supplier.destroy();
    res.json({ message: 'Supplier removed' });
  } catch (error) {
    console.error('Error deleting supplier:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/suppliers/:id/products/:productId   body: { supplierSku?, costPrice? }
export const linkSupplierProduct = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const supplier = await db.Supplier.findByPk(req.params.id);
    const product = await db.Product.findByPk(req.params.productId);
    if (!supplier || !product || product.deletedAt) return res.status(404).json({ message: 'Supplier or product not found' });
    const { supplierSku, costPrice } = req.body || {};
    if (costPrice !== undefined && costPrice !== null && !(typeof costPrice === 'number' && Number.isFinite(costPrice) && costPrice >= 0 && costPrice <= 100000000)) {
      return res.status(400).json({ message: 'costPrice must be a number, 0 or more' });
    }
    const existing = await db.SupplierProduct.findOne({ where: { supplierId: supplier.id, productId: product.id } });
    const values = { supplierSku: clean(supplierSku, 80) || null, costPrice: costPrice ?? null };
    if (existing) await existing.update(values);
    else await db.SupplierProduct.create({ supplierId: supplier.id, productId: product.id, ...values });
    res.json({ supplierId: supplier.id, productId: product.id, ...values });
  } catch (error) {
    console.error('Error linking supplier product:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/admin/suppliers/:id/products/:productId
export const unlinkSupplierProduct = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const removed = await db.SupplierProduct.destroy({ where: { supplierId: req.params.id, productId: req.params.productId } });
    if (!removed) return res.status(404).json({ message: 'That product is not linked to this supplier' });
    res.json({ message: 'Unlinked' });
  } catch (error) {
    console.error('Error unlinking supplier product:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
