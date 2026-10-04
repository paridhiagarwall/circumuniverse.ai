import { Op } from 'sequelize';
import { tenantDb } from './tenantScope.js';

export const ATTRIBUTE_TYPES = ['text', 'number', 'select'];
export const KEY_PATTERN = /^[a-z][a-z0-9_]{1,40}$/;

// Checks `input` ({ key: value }) against the workspace's attribute definitions.
// Returns { values: [{ definition, value|null }] } or { error }. A null/empty
// value means "remove". On create every required attribute must be present.
export const validateAttributeInput = async (tenantId, input, { creating = false } = {}) => {
  const db = tenantDb(tenantId);
  const defs = await db.ProductAttributeDefinition.findAll();
  const byKey = new Map(defs.map((d) => [d.key, d]));
  const given = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const values = [];
  for (const [key, raw] of Object.entries(given)) {
    const def = byKey.get(key);
    if (!def) return { error: `Unknown product field "${key}"` };
    const text = raw === null || raw === undefined ? '' : String(raw).trim();
    if (text === '') {
      if (def.required) return { error: `${def.labelEn} is required` };
      values.push({ definition: def, value: null });
      continue;
    }
    if (text.length > 200) return { error: `${def.labelEn} is too long (200 characters at most)` };
    if (def.type === 'number' && !Number.isFinite(Number(text))) return { error: `${def.labelEn} must be a number` };
    if (def.type === 'select' && !(def.options || []).includes(text)) return { error: `${def.labelEn} must be one of: ${(def.options || []).join(', ')}` };
    values.push({ definition: def, value: text });
  }
  if (creating) {
    const have = new Set(values.filter((v) => v.value !== null).map((v) => v.definition.key));
    const missing = defs.filter((d) => d.required && !have.has(d.key));
    if (missing.length) return { error: `${missing.map((d) => d.labelEn).join(', ')} ${missing.length === 1 ? 'is' : 'are'} required` };
  }
  return { values };
};

// Writes validated values for one product (null deletes). Runs inside the caller's transaction.
export const saveAttributeValues = async (tenantId, productId, values, transaction) => {
  const db = tenantDb(tenantId);
  for (const { definition, value } of values) {
    if (value === null) {
      // eslint-disable-next-line no-await-in-loop
      await db.ProductAttributeValue.destroy({ where: { productId, definitionId: definition.id }, transaction });
    } else {
      // eslint-disable-next-line no-await-in-loop
      await db.ProductAttributeValue.upsert({ productId, definitionId: definition.id, value }, { transaction });
    }
  }
};

// Returns the products as plain objects with `attributes: [{ key, labelEn, labelHi, type, value }]`
// (visible definitions only, in the owner's order).
export const attachAttributes = async (tenantId, products) => {
  const plain = products.map((p) => (typeof p.toJSON === 'function' ? p.toJSON() : p));
  if (!plain.length) return plain;
  const db = tenantDb(tenantId);
  const rows = await db.ProductAttributeValue.findAll({ where: { productId: plain.map((p) => p.id) } });
  if (!rows.length) return plain.map((p) => ({ ...p, attributes: [] }));
  const defs = await db.ProductAttributeDefinition.findAll({ where: { visible: true }, order: [['sortOrder', 'ASC'], ['key', 'ASC']] });
  const order = new Map(defs.map((d, i) => [d.id, i]));
  const defById = new Map(defs.map((d) => [d.id, d]));
  const byProduct = {};
  for (const r of rows) {
    const d = defById.get(r.definitionId);
    if (!d) continue;
    (byProduct[r.productId] ||= []).push({ order: order.get(d.id), key: d.key, labelEn: d.labelEn, labelHi: d.labelHi, type: d.type, value: r.value });
  }
  return plain.map((p) => ({ ...p, attributes: (byProduct[p.id] || []).sort((a, b) => a.order - b.order).map(({ order: _o, ...rest }) => rest) }));
};

// Product ids whose attribute `key` equals `value` (case-insensitive), for filtering.
export const productIdsByAttribute = async (tenantId, filters) => {
  const db = tenantDb(tenantId);
  let ids = null;
  for (const [key, value] of Object.entries(filters || {})) {
    if (typeof value !== 'string' || !value.trim()) continue;
    // eslint-disable-next-line no-await-in-loop
    const def = await db.ProductAttributeDefinition.findOne({ where: { key } });
    if (!def) return [];
    // eslint-disable-next-line no-await-in-loop
    const rows = await db.ProductAttributeValue.findAll({ where: { definitionId: def.id, value: { [Op.iLike]: value.trim() } }, attributes: ['productId'] });
    const found = rows.map((r) => r.productId);
    ids = ids === null ? found : ids.filter((id) => found.includes(id));
    if (!ids.length) return [];
  }
  return ids;
};
