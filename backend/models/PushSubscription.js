import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// One row per browser/device a customer allowed notifications on (issue #108).
const PushSubscription = sequelize.define('PushSubscription', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  endpoint: { type: DataTypes.TEXT, allowNull: false, unique: true },
  p256dh: { type: DataTypes.TEXT, allowNull: false },
  auth: { type: DataTypes.TEXT, allowNull: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default PushSubscription;
