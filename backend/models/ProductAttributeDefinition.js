import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A product field a workspace has chosen to use (vehicle make, voltage, pack
// size, ...). Seeded from an industry template at signup and then the owner's
// to rename, hide, require or extend. Products store values, not columns, so no
// industry's fields are baked into the platform.
const ProductAttributeDefinition = sequelize.define('ProductAttributeDefinition', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  key: { type: DataTypes.TEXT, allowNull: false },
  labelEn: { type: DataTypes.TEXT, allowNull: false },
  labelHi: { type: DataTypes.TEXT },
  // text | number | select
  type: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'text' },
  options: { type: DataTypes.JSONB },
  required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  visible: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['tenantId', 'key'], name: 'ProductAttributeDefinition_tenant_key_key' }],
});

export default ProductAttributeDefinition;
