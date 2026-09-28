import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const User = sequelize.define('User', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.TEXT, allowNull: false },
  phone: { type: DataTypes.TEXT, allowNull: false, unique: true },
  // ISO 3166-1 alpha-2 (e.g. 'IN', 'US') of the country `phone` was validated against —
  // needed because the same digit string can be a valid number in one country and not
  // another. Every pre-existing row is a 10-digit number, consistent with 'IN'.
  phoneCountry: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'IN' },
  email: { type: DataTypes.TEXT, allowNull: false, unique: true },
  password: { type: DataTypes.TEXT, allowNull: false },
  role: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'user' },
  companyName: { type: DataTypes.TEXT },
  gstNumber: { type: DataTypes.TEXT },
  // What the business does (e.g. 'Garage / Workshop') — collected by Circumly
  // onboarding and editable in Account Settings. Free text capped server-side.
  businessType: { type: DataTypes.TEXT },
  address: { type: DataTypes.JSONB },
  notificationPrefs: { type: DataTypes.JSONB },
  isVerified: { type: DataTypes.BOOLEAN, defaultValue: false },
  tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // bcrypt hash of the current one-time code (email verify or password reset).
  // Null when no code is outstanding or after it's been consumed.
  otpHash: { type: DataTypes.TEXT },
  otpExpiresAt: { type: DataTypes.DATE },
  otpPurpose: { type: DataTypes.TEXT }, // 'verify' | 'reset'
  otpAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default User;
