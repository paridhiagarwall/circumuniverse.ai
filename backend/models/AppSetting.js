import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const AppSetting = sequelize.define('AppSetting', {
  tenantId: tenantColumn,
  key: { type: DataTypes.TEXT, primaryKey: true },
  value: { type: DataTypes.JSONB, allowNull: false },
  updatedBy: { type: DataTypes.TEXT },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default AppSetting;
