import { tenantDb } from '../utils/tenantScope.js';
import { recordAdminAction } from '../utils/auditLog.js';
import { ATTRIBUTE_TYPES, KEY_PATTERN } from '../utils/attributes.js';
import { INDUSTRY_TEMPLATES } from '../utils/industryTemplates.js';

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const parseDefinition = (body, { creating }) => {
  const out = {};
  if (creating || body.key !== undefined) {
    const key = clean(body.key, 60).toLowerCase();
    if (!KEY_PATTERN.test(key)) return { error: 'key must be 2-41 characters: lowercase letters, digits and underscores, starting with a letter' };
    out.key = key;
  }
  if (creating || body.labelEn !== undefined) {
    const labelEn = clean(body.labelEn, 80);
    if (labelEn.length < 2) return { error: 'labelEn is required' };
    out.labelEn = labelEn;
  }
  if (body.labelHi !== undefined) out.labelHi = clean(body.labelHi, 80) || null;
  if (body.type !== undefined) {
    if (!ATTRIBUTE_TYPES.includes(body.type)) return { error: `type must be one of: ${ATTRIBUTE_TYPES.join(', ')}` };
    out.type = body.type;
  }
  if (body.options !== undefined) {
    if (body.options === null) out.options = null;
    else if (!Array.isArray(body.options) || body.options.length > 50 || body.options.some((o) => typeof o !== 'string' || !o.trim() || o.length > 60)) {
      return { error: 'options must be a list of up to 50 short, non-empty texts' };
    } else out.options = [...new Set(body.options.map((o) => o.trim()))];
  }
  for (const flag of ['required', 'visible']) {
    if (body[flag] !== undefined) {
      if (typeof body[flag] !== 'boolean') return { error: `${flag} must be true or false` };
      out[flag] = body[flag];
    }
  }
  if (body.sortOrder !== undefined) {
    if (!Number.isInteger(body.sortOrder) || body.sortOrder < 0 || body.sortOrder > 10000) return { error: 'sortOrder must be a whole number from 0 to 10000' };
    out.sortOrder = body.sortOrder;
  }
  return { value: out };
};

// @route GET /api/attributes  — visible fields, for product pages and filters (public per workspace)
export const listVisibleAttributes = async (req, res) => {
  try {
    const defs = await tenantDb(req.tenantId).ProductAttributeDefinition.findAll({ where: { visible: true }, order: [['sortOrder', 'ASC'], ['key', 'ASC']] });
    res.json(defs.map((d) => ({ key: d.key, labelEn: d.labelEn, labelHi: d.labelHi, type: d.type, options: d.options })));
  } catch (error) {
    console.error('Error listing attributes:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route GET /api/admin/attributes
export const listAttributes = async (req, res) => {
  try {
    res.json(await tenantDb(req.tenantId).ProductAttributeDefinition.findAll({ order: [['sortOrder', 'ASC'], ['key', 'ASC']] }));
  } catch (error) {
    console.error('Error listing attributes:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/admin/attributes
export const createAttribute = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const { value, error } = parseDefinition(req.body || {}, { creating: true });
    if (error) return res.status(400).json({ message: error });
    if (value.type === 'select' && !(value.options || []).length) return res.status(400).json({ message: 'A choice field needs at least one option' });
    if (await db.ProductAttributeDefinition.findOne({ where: { key: value.key } })) return res.status(409).json({ message: `A field with the key "${value.key}" already exists` });
    const created = await db.ProductAttributeDefinition.create({ ...value, sortOrder: value.sortOrder ?? (await db.ProductAttributeDefinition.count()) });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'create_attribute', targetType: 'ProductAttribute', targetId: created.id, details: { key: created.key } });
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating attribute:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route PUT /api/admin/attributes/:id   (the key itself cannot change: values are stored against the definition)
export const updateAttribute = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const def = await db.ProductAttributeDefinition.findByPk(req.params.id);
    if (!def) return res.status(404).json({ message: 'Field not found' });
    if (req.body?.key !== undefined && req.body.key !== def.key) return res.status(400).json({ message: 'The key of a field cannot be changed' });
    const { value, error } = parseDefinition({ ...req.body, key: undefined }, { creating: false });
    if (error) return res.status(400).json({ message: error });
    const type = value.type || def.type;
    const options = value.options !== undefined ? value.options : def.options;
    if (type === 'select' && !(options || []).length) return res.status(400).json({ message: 'A choice field needs at least one option' });
    await def.update(value);
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'update_attribute', targetType: 'ProductAttribute', targetId: def.id, details: { key: def.key, fields: Object.keys(value) } });
    res.json(def);
  } catch (error) {
    console.error('Error updating attribute:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route DELETE /api/admin/attributes/:id   (removes the field and its values on products)
export const deleteAttribute = async (req, res) => {
  try {
    const db = tenantDb(req.tenantId);
    const def = await db.ProductAttributeDefinition.findByPk(req.params.id);
    if (!def) return res.status(404).json({ message: 'Field not found' });
    const used = await db.ProductAttributeValue.count({ where: { definitionId: def.id } });
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'delete_attribute', targetType: 'ProductAttribute', targetId: def.id, details: { key: def.key, productsAffected: used } });
    await def.destroy();
    res.json({ message: 'Field removed', productsAffected: used });
  } catch (error) {
    console.error('Error deleting attribute:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route POST /api/admin/attributes/apply-template   body: { template }
// Adds the template's fields that this workspace does not have yet; never touches existing ones.
export const applyTemplate = async (req, res) => {
  try {
    const template = INDUSTRY_TEMPLATES[req.body?.template];
    if (!template) return res.status(400).json({ message: `template must be one of: ${Object.keys(INDUSTRY_TEMPLATES).join(', ')}` });
    const db = tenantDb(req.tenantId);
    const existing = new Set((await db.ProductAttributeDefinition.findAll({ attributes: ['key'] })).map((d) => d.key));
    let added = 0;
    let order = await db.ProductAttributeDefinition.count();
    for (const a of template.attributes) {
      if (existing.has(a.key)) continue;
      // eslint-disable-next-line no-await-in-loop
      await db.ProductAttributeDefinition.create({ ...a, sortOrder: order });
      order += 1; added += 1;
    }
    await recordAdminAction({ tenantId: req.tenantId, adminId: req.user.id, action: 'apply_attribute_template', targetType: 'ProductAttribute', targetId: req.body.template, details: { added } });
    res.json({ added });
  } catch (error) {
    console.error('Error applying template:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};
