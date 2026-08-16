import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Product = sequelize.define('Product', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  slug: { type: DataTypes.TEXT, allowNull: false, unique: true },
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
  ordersCount: { type: DataTypes.INTEGER, defaultValue: 0 },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default Product;
