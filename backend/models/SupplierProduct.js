import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Which products a supplier provides, with the supplier's own code and what the
// workspace pays for it (a cost, never shown to customers).
const SupplierProduct = sequelize.define('SupplierProduct', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  supplierId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Supplier', key: 'id' }, onDelete: 'CASCADE' },
  productId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Product', key: 'id' }, onDelete: 'CASCADE' },
  supplierSku: { type: DataTypes.TEXT },
  costPrice: { type: DataTypes.DOUBLE },
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['tenantId', 'supplierId', 'productId'], name: 'SupplierProduct_tenant_supplier_product_key' }],
});

export default SupplierProduct;
