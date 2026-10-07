import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Optional stock count for a product (issues #156, #157, #162). A product with
// no row here is untracked and behaves exactly as before (manual inStock flag).
// A separate table, not a Product column: no ALTER on a live table.
const ProductStock = sequelize.define('ProductStock', {
  tenantId: tenantColumn,
  productId: { type: DataTypes.TEXT, primaryKey: true },
  quantity: { type: DataTypes.INTEGER, allowNull: false },
  lowStockThreshold: { type: DataTypes.INTEGER, allowNull: true }
}, { timestamps: false });

export default ProductStock;
