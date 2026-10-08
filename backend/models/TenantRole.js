import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A role a workspace defined for itself: a name and the permissions it grants
// (names from utils/permissions.js). Members hold it through
// TenantMembership.roleId with role 'custom'.
const TenantRole = sequelize.define('TenantRole', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.TEXT, allowNull: false },
  permissions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, {
  indexes: [{ unique: true, fields: ['tenantId', 'name'], name: 'TenantRole_tenant_name_key' }],
});

export default TenantRole;
