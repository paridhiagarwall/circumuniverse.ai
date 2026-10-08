import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// Links a global User identity to a Tenant with a role. A user may belong to
// several tenants in the data model; the active one for a request is resolved
// server-side from here (middleware/tenantContext.js), never from the client.
// No default tenant on purpose: a membership always names its tenant.
const TenantMembership = sequelize.define('TenantMembership', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'User', key: 'id' }, onDelete: 'CASCADE' },
  tenantId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Tenant', key: 'id' } },
  // owner | admin | manager | sales | inventory | finance | viewer | custom | customer
  role: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'customer' },
  // Set when role is 'custom': the workspace-defined role this member holds.
  roleId: { type: DataTypes.TEXT, references: { model: 'TenantRole', key: 'id' } },
  // active | invited | revoked
  status: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'active' },
  joinedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, {
  indexes: [{ unique: true, fields: ['userId', 'tenantId'] }, { fields: ['tenantId'] }],
});

export default TenantMembership;
