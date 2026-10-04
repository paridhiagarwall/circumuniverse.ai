import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// A tenant's right to use the platform. This is what the TENANT pays
// CircumUniverse; it has nothing to do with the payments the tenant's own
// customers make on orders (those stay on Order and the tenant's Razorpay).
// One row per tenant.
const Subscription = sequelize.define('Subscription', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  tenantId: { type: DataTypes.TEXT, allowNull: false, unique: true, references: { model: 'Tenant', key: 'id' } },
  planKey: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Plan', key: 'key' } },
  // trial | active | past_due | cancelled | expired | suspended
  status: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'trial' },
  trialEndsAt: { type: DataTypes.DATE },
  currentPeriodEnd: { type: DataTypes.DATE },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { timestamps: false });

export default Subscription;
