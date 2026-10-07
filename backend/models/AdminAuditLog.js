import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Records every destructive admin action (issue #171: "no server-side audit
// trail ... data is gone immediately with no recovery path"). `details`
// captures enough of the deleted row to be useful after the fact (its name,
// slug, etc.) since the row itself is gone and can't be looked up again.
const AdminAuditLog = sequelize.define('AdminAuditLog', {
  // Null for platform-wide events (for example editing a plan) that belong to no
  // single tenant; tenants only ever see rows carrying their own id.
  tenantId: { ...tenantColumn, allowNull: true },
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  adminId: { type: DataTypes.TEXT, allowNull: false },
  action: { type: DataTypes.TEXT, allowNull: false }, // e.g. 'delete_category'
  targetType: { type: DataTypes.TEXT, allowNull: false }, // e.g. 'Category'
  targetId: { type: DataTypes.TEXT, allowNull: false },
  details: { type: DataTypes.JSONB },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default AdminAuditLog;
