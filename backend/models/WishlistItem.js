import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const WishlistItem = sequelize.define('WishlistItem', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  productId: { type: DataTypes.TEXT, allowNull: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['userId', 'productId'] }]
});

export default WishlistItem;
