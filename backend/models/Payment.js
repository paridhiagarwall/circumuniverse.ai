import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A payment a tenant's CUSTOMER made to the tenant for an order (through the
// tenant's own Razorpay account). Distinct from Subscription/BillingEvent,
// which are what the tenant pays CircumUniverse. The unique key on the
// provider's payment id is what makes duplicate callbacks and webhooks safe.
const Payment = sequelize.define('Payment', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  orderId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Order', key: 'id' }, onDelete: 'CASCADE' },
  provider: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'razorpay' },
  providerOrderId: { type: DataTypes.TEXT },
  providerPaymentId: { type: DataTypes.TEXT, allowNull: false },
  // paise
  amount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // captured | failed | refunded
  status: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'captured' },
  // verify (the customer's browser returned) | webhook (the gateway told us)
  source: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'verify' },
  note: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['tenantId', 'provider', 'providerPaymentId'], name: 'Payment_tenant_provider_payment_key' }, { fields: ['orderId'] }],
});

export default Payment;
