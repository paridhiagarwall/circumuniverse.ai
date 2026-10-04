import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// Append-only history of subscription changes (trial started, plan changed,
// suspended, ...). Provider payment events will land here too once a billing
// provider is connected.
const BillingEvent = sequelize.define('BillingEvent', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  tenantId: { type: DataTypes.TEXT, allowNull: false, references: { model: 'Tenant', key: 'id' } },
  type: { type: DataTypes.TEXT, allowNull: false },
  payload: { type: DataTypes.JSONB },
  actor: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { timestamps: false });

export default BillingEvent;
