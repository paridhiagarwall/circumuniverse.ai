import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const ProductAttributeValue = sequelize.define('ProductAttributeValue', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  productId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Product', key: 'id' }, onDelete: 'CASCADE' },
  definitionId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'ProductAttributeDefinition', key: 'id' }, onDelete: 'CASCADE' },
  value: { type: DataTypes.TEXT, allowNull: false },
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['productId', 'definitionId'], name: 'ProductAttributeValue_product_definition_key' }, { fields: ['definitionId', 'value'] }],
});

export default ProductAttributeValue;
