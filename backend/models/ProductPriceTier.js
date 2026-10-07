import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Quantity price breaks (issue #107): buying minQty or more of a product costs
// unitPrice each. A product with no rows has no breaks and sells at its normal
// price. A separate table, not Product columns: no ALTER on a live table.
const ProductPriceTier = sequelize.define('ProductPriceTier', {
  tenantId: tenantColumn,
  productId: { type: DataTypes.TEXT, primaryKey: true },
  minQty: { type: DataTypes.INTEGER, primaryKey: true },
  unitPrice: { type: DataTypes.DOUBLE, allowNull: false }
}, { timestamps: false });

export default ProductPriceTier;
