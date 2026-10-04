import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// HSN code per product (issue #92). A separate table rather than a Product
// column: adding a column to a live table would break every product query if
// a deploy ever landed before its migration.
const ProductTax = sequelize.define('ProductTax', {
  tenantId: tenantColumn,
  productId: { type: DataTypes.TEXT, primaryKey: true },
  hsnCode: { type: DataTypes.TEXT, allowNull: false }
}, { timestamps: false });

export default ProductTax;
