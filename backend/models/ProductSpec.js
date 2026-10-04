import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const ProductSpec = sequelize.define('ProductSpec', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  keyEn: { type: DataTypes.TEXT },
  keyHi: { type: DataTypes.TEXT },
  valEn: { type: DataTypes.TEXT },
  valHi: { type: DataTypes.TEXT },
  productId: { type: DataTypes.TEXT, allowNull: false }
});

export default ProductSpec;
