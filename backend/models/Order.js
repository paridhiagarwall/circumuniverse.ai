import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const Order = sequelize.define('Order', {
  tenantId: tenantColumn,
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
  // No default — 'Bank Transfer' was the old manual-payment concept, removed.
  // Every priced order pays via Razorpay now ('pay_now' or 'scheduled'), set
  // once payment actually completes; null until then.
  paymentMethod: { type: DataTypes.TEXT },
  gstNumber: { type: DataTypes.TEXT },
  // Despite the column name, this is the DISPATCH date (the day SNE ships
  // the order), not a delivery-date promise — see Checkout.jsx/OrderDetails.jsx
  // copy. Kept as-is to avoid a rename migration; only the UI label changed.
  deliveryDate: { type: DataTypes.TEXT },
  shippingAddress: { type: DataTypes.JSONB },
  idempotencyKey: { type: DataTypes.TEXT },
  // Razorpay order id — one per SNE order, reused across every installment.
  // For a scheduled order this same id is used for both the 20% advance and
  // the remaining-balance payment (Razorpay's native partial_payment
  // feature tracks amount_paid/amount_due on it). razorpayPaymentId holds
  // the most recent verified payment id.
  razorpayOrderId: { type: DataTypes.TEXT },
  razorpayPaymentId: { type: DataTypes.TEXT },
  // How many times the customer has moved the dispatch date after the
  // order was scheduled. Capped at 2 (see reschedule endpoint).
  rescheduleCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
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
