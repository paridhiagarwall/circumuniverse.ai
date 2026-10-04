import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const Category = sequelize.define('Category', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  slug: { type: DataTypes.TEXT, allowNull: false, unique: true },
  nameEn: { type: DataTypes.TEXT, allowNull: false },
  nameHi: { type: DataTypes.TEXT, allowNull: false },
  icon: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default Category;
