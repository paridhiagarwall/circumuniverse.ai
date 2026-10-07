import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const Timeline = sequelize.define('Timeline', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  status: { type: DataTypes.TEXT },
  label: { type: DataTypes.TEXT },
  labelHi: { type: DataTypes.TEXT },
  done: { type: DataTypes.BOOLEAN, defaultValue: false },
  date: { type: DataTypes.TEXT },
  orderId: { type: DataTypes.TEXT, allowNull: false }
}, { timestamps: false });

export default Timeline;
