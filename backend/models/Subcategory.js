import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const Subcategory = sequelize.define('Subcategory', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  slug: { type: DataTypes.TEXT, allowNull: false },
  nameEn: { type: DataTypes.TEXT, allowNull: false },
  nameHi: { type: DataTypes.TEXT, allowNull: false },
  categoryId: { type: DataTypes.TEXT, allowNull: false }
}, {
  indexes: [
    { unique: true, fields: ['tenantId', 'slug'], name: 'Subcategory_tenantId_slug_key' }
  ]
});

export default Subcategory;
