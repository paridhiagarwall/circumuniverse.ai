import { DataTypes } from 'sequelize';

// The first tenant is the existing business. Its id is fixed so every
// environment (production, CI, a developer's database) agrees on it and the
// migration, the bootstrap and the tests can all refer to it.
export const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

// Models that are NOT owned by a tenant: global identity and platform tables.
// Every other model must carry a tenantId (checked by tenantFoundation test, so
// a new model cannot be added without deciding which side it is on).
export const GLOBAL_MODELS = ['Tenant', 'User', 'Session', 'DeletedAccount', 'Plan'];

// TRANSITIONAL DEFAULT: until request-level tenant resolution lands (Phase 2),
// every write belongs to the only tenant, exactly as before. Rows therefore get
// Tenant 1 when code does not say otherwise. Once every write path passes the
// resolved tenant, this default is removed so a forgotten path fails loudly
// instead of silently landing in Tenant 1 (the tenantFoundation test tracks it).
export const tenantColumn = {
  type: DataTypes.TEXT,
  allowNull: false,
  defaultValue: DEFAULT_TENANT_ID,
  references: { model: 'Tenant', key: 'id' },
};
