import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const OrderMessage = sequelize.define('OrderMessage', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  orderId: { type: DataTypes.TEXT, allowNull: false },
  senderId: { type: DataTypes.TEXT, allowNull: false },
  senderRole: { type: DataTypes.TEXT, allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default OrderMessage;
