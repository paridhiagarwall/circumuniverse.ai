import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const Product = sequelize.define('Product', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  slug: { type: DataTypes.TEXT, allowNull: false },
  nameEn: { type: DataTypes.TEXT, allowNull: false },
  nameHi: { type: DataTypes.TEXT, allowNull: false },
  categoryId: { type: DataTypes.TEXT, allowNull: false },
  subcategoryId: { type: DataTypes.TEXT, allowNull: false },
  price: { type: DataTypes.DOUBLE, allowNull: false },
  unitEn: { type: DataTypes.TEXT, defaultValue: 'piece' },
  unitHi: { type: DataTypes.TEXT, defaultValue: 'पीस' },
  image: { type: DataTypes.TEXT },
  inStock: { type: DataTypes.BOOLEAN, defaultValue: true },
  brand: { type: DataTypes.TEXT },
  detailsEn: { type: DataTypes.TEXT },
  detailsHi: { type: DataTypes.TEXT },
  // Both columns already existed in Postgres (mrp double precision, sku text)
  // but were never declared here — invisible to Sequelize, so no API
  // response, controller, or frontend page could ever read or write them.
  mrp: { type: DataTypes.DOUBLE },
  sku: { type: DataTypes.TEXT },
  minOrder: { type: DataTypes.INTEGER, defaultValue: 1 },
  ordersCount: { type: DataTypes.INTEGER, defaultValue: 0 },
  // 'product' (physical, stock-tracked via a separate ProductStock row) or
  // 'service' (never stock-tracked, no shipping relevance).
  type: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'product' },
  // Soft-delete flag. A hard product.destroy() left OrderItem.productId (no
  // FK constraint, deliberately nullable for custom items) dangling — the
  // row it pointed to was just gone. Marking deletedAt instead keeps that
  // reference resolvable forever; deleted products are just filtered out of
  // every customer/admin-facing query (see productController.js).
  deletedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
  indexes: [
    { unique: true, fields: ['tenantId', 'slug'], name: 'Product_tenantId_slug_key' }
  ]
});

export default Product;
