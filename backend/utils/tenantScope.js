import { Op } from 'sequelize';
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
  upsert: (values, o) => Model.upsert({ ...values, tenantId }, o),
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

// User is a global identity table, so "users of this workspace" means users with
// an active membership in it. Spread into a User where clause:
//   User.findAll({ where: { ...memberFilter(req.tenantId), name: ... } })
// When the same clause also names `id`, combine with Op.and instead of spreading,
// or the explicit id replaces this filter:
//   where: { [Op.and]: [memberFilter(tenantId), { id }] }
// (the tenant id is escaped by Sequelize, never concatenated raw).
export const memberFilter = (tenantId, roles) => ({
  id: {
    [Op.in]: sequelize.literal(
      `(SELECT "userId" FROM "TenantMembership" WHERE "tenantId" = ${sequelize.escape(tenantId)} AND "status" = 'active'` +
      (roles?.length ? ` AND "role" IN (${roles.map((r) => sequelize.escape(r)).join(', ')})` : '') + ')'
    ),
  },
});
