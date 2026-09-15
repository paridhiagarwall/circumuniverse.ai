import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// One row per issued JWT (see authController.js generateToken's sessionId
// claim) — lets a user see and revoke a single device/browser instead of
// only the all-or-nothing tokenVersion bump on password change.
const Session = sequelize.define('Session', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  userAgent: { type: DataTypes.TEXT },
  ip: { type: DataTypes.TEXT },
  lastActiveAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  revokedAt: { type: DataTypes.DATE },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default Session;
