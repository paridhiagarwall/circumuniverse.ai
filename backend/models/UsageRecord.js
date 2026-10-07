import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// Metered usage per tenant (for example AI requests). Counted per calendar
// month by utils/entitlements.js.
const UsageRecord = sequelize.define('UsageRecord', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  tenantId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Tenant', key: 'id' } },
  metric: { type: DataTypes.TEXT, allowNull: false },
  quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  meta: { type: DataTypes.JSONB },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { timestamps: false });

export default UsageRecord;
