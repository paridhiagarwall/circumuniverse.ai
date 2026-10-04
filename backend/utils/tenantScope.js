import { sequelize } from '../models/index.js';
import { GLOBAL_MODELS } from '../models/tenantColumn.js';

// Tenant-scoped access to the models. Controllers call tenantDb(req.tenantId)
// and use db.Product.findAll(...), db.Order.create(...), so a query cannot
// forget the tenant: reads gain `tenantId` in their where clause and writes get
// the tenant stamped on. Anything that would address rows outside the tenant
// (an id belonging to another tenant) simply finds nothing.
//
// Invariant relied on for joins: a child row always belongs to the same tenant
// as its parent, because children are only ever created through this helper
// with the parent loaded from the same tenant.

const withTenant = (tenantId, options = {}) => ({
  ...options,
  where: { ...(options.where || {}), tenantId },
});

const scopeModel = (Model, tenantId) => ({
  findAll: (o) => Model.findAll(withTenant(tenantId, o)),
  findOne: (o) => Model.findOne(withTenant(tenantId, o)),
  findAndCountAll: (o) => Model.findAndCountAll(withTenant(tenantId, o)),
  findByPk: (id, o = {}) => Model.findOne(withTenant(tenantId, { ...o, where: { ...(o.where || {}), [Model.primaryKeyAttribute]: id } })),
  count: (o) => Model.count(withTenant(tenantId, o)),
  sum: (field, o) => Model.sum(field, withTenant(tenantId, o)),
  max: (field, o) => Model.max(field, withTenant(tenantId, o)),
  min: (field, o) => Model.min(field, withTenant(tenantId, o)),
  create: (values, o) => Model.create({ ...values, tenantId }, o),
  bulkCreate: (rows, o) => Model.bulkCreate(rows.map((r) => ({ ...r, tenantId })), o),
  update: (values, o) => Model.update(values, withTenant(tenantId, o)),
  destroy: (o) => Model.destroy(withTenant(tenantId, o)),
  // The raw model, for associations in `include` and for type checks only.
  model: Model,
});

export const tenantDb = (tenantId) => {
  if (!tenantId || typeof tenantId !== 'string') {
    throw new Error('tenantDb requires a resolved tenant id');
  }
  const scoped = {};
  for (const [name, Model] of Object.entries(sequelize.models)) {
    if (GLOBAL_MODELS.includes(name)) continue;
    scoped[name] = scopeModel(Model, tenantId);
  }
  return scoped;
};
