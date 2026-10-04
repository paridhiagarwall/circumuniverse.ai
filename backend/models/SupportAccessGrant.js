import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// A time-limited, reasoned permission for a platform administrator to look at
// one tenant's data (read-only). Platform staff have no standing access to any
// tenant; this row is the only way in, and it expires or can be revoked.
const SupportAccessGrant = sequelize.define('SupportAccessGrant', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  tenantId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Tenant', key: 'id' } },
  platformUserId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'User', key: 'id' } },
  reason: { type: DataTypes.TEXT, allowNull: false },
  grantedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  revokedAt: { type: DataTypes.DATE },
}, { timestamps: false });

export default SupportAccessGrant;
