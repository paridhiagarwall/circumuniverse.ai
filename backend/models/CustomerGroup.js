import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A named group of customers sharing one percentage discount off the normal
// price. See utils/pricing.js for where it sits in the price precedence.
const CustomerGroup = sequelize.define('CustomerGroup', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.TEXT, allowNull: false },
  discountPercent: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 0 },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, {
  indexes: [{ unique: true, fields: ['tenantId', 'name'], name: 'CustomerGroup_tenant_name_key' }],
});

export default CustomerGroup;
