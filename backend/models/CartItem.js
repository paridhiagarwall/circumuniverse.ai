import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const CartItem = sequelize.define('CartItem', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  productId: { type: DataTypes.TEXT },
  type: { type: DataTypes.TEXT, defaultValue: 'product' },
  nameEn: { type: DataTypes.TEXT },
  nameHi: { type: DataTypes.TEXT },
  price: { type: DataTypes.DOUBLE },
  qty: { type: DataTypes.INTEGER, allowNull: false },
  orderType: { type: DataTypes.TEXT, allowNull: false },
  attachmentUrl: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default CartItem;
