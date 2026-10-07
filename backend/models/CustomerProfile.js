import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// What a workspace knows about one of its customers beyond their account:
// agreed payment terms, a credit limit and internal notes. These are records for
// the team; nothing blocks an order on them yet.
const CustomerProfile = sequelize.define('CustomerProfile', {
  tenantId: tenantColumn,
  userId: { type: DataTypes.TEXT, primaryKey: true, references: { model: 'User', key: 'id' }, onDelete: 'CASCADE' },
  paymentTermsDays: { type: DataTypes.INTEGER },
  creditLimit: { type: DataTypes.DOUBLE },
  notes: { type: DataTypes.TEXT },
  groupId: { type: DataTypes.TEXT, references: { model: 'CustomerGroup', key: 'id' }, onDelete: 'SET NULL' },
  updatedBy: { type: DataTypes.TEXT },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { timestamps: false });

export default CustomerProfile;
