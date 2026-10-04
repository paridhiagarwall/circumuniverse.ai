import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// A subscription plan. `limits` is the single place plan sizes live; code asks
// utils/entitlements.js, never a plan name. A limit of null means unlimited.
// Keys: maxUsers, maxProducts, maxCustomers, maxOrdersPerMonth, aiRequestsPerMonth,
// storageMb (numbers) and bulkImport (boolean).
const Plan = sequelize.define('Plan', {
  key: { type: DataTypes.TEXT, primaryKey: true },
  name: { type: DataTypes.TEXT, allowNull: false },
  limits: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  // Prices are the owner's decision; null = not set / not for sale yet.
  priceMonthly: { type: DataTypes.INTEGER },
  trialDays: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { timestamps: false });

export default Plan;
