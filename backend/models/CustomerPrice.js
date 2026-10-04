import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A price agreed with one customer for one product (a contract price). It
// replaces the normal price for that customer; see utils/pricing.js for how it
// combines with quantity breaks.
const CustomerPrice = sequelize.define('CustomerPrice', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'User', key: 'id' }, onDelete: 'CASCADE' },
  productId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Product', key: 'id' }, onDelete: 'CASCADE' },
  unitPrice: { type: DataTypes.DOUBLE, allowNull: false },
  updatedBy: { type: DataTypes.TEXT },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['tenantId', 'userId', 'productId'], name: 'CustomerPrice_tenant_user_product_key' }],
});

export default CustomerPrice;
