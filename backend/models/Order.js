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
  idempotencyKey: { type: DataTypes.TEXT },
  // Razorpay order id created when the customer picks an online payment
  // option (pay_now/advance) — set as soon as checkout starts, before the
  // payment itself is confirmed. razorpayPaymentId is only set once a
  // payment signature has been verified (see verifyRazorpayPayment).
  razorpayOrderId: { type: DataTypes.TEXT },
  razorpayPaymentId: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
  indexes: [
    // Idempotency keys only need to be unique per-user, not globally — two different
    // users independently generating the same key must not collide (see backend fix notes).
    { unique: true, fields: ['userId', 'idempotencyKey'], name: 'order_user_idempotency_key_unique' }
  ]
});

export default Order;
