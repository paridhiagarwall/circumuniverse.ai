import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Order = sequelize.define('Order', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  orderType: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.TEXT, defaultValue: 'Pending' },
  statusHi: { type: DataTypes.TEXT, defaultValue: 'लंबित' },
  total: { type: DataTypes.DOUBLE, allowNull: false },
  advance: { type: DataTypes.DOUBLE, defaultValue: 0 },
  gstAmount: { type: DataTypes.DOUBLE, defaultValue: 0 },
  paymentStatus: { type: DataTypes.TEXT, defaultValue: 'Payment Due' },
  paymentStatusHi: { type: DataTypes.TEXT, defaultValue: 'भुगतान बाकी' },
  paymentMethod: { type: DataTypes.TEXT, defaultValue: 'Bank Transfer' },
  gstNumber: { type: DataTypes.TEXT },
  deliveryDate: { type: DataTypes.TEXT },
  shippingAddress: { type: DataTypes.JSONB },
  idempotencyKey: { type: DataTypes.TEXT, unique: true },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default Order;
