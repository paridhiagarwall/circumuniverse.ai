import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const AppSetting = sequelize.define('AppSetting', {
  // Primary key is (key, tenantId): each tenant has its own value per setting.
  key: { type: DataTypes.TEXT, primaryKey: true },
  tenantId: { ...tenantColumn, primaryKey: true },
  value: { type: DataTypes.JSONB, allowNull: false },
  updatedBy: { type: DataTypes.TEXT },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default AppSetting;
