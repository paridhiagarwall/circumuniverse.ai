import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Immutable once issued: seller, buyer, lines and tax are snapshots taken at
// issue time, so later edits to settings, products or prices never rewrite a
// tax document that was already given to a customer.
const Invoice = sequelize.define('Invoice', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  orderId: { type: DataTypes.TEXT, allowNull: false, unique: true },
  number: { type: DataTypes.TEXT, allowNull: false },
  issuedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  seller: { type: DataTypes.JSONB, allowNull: false },
  buyer: { type: DataTypes.JSONB, allowNull: false },
  lines: { type: DataTypes.JSONB, allowNull: false },
  tax: { type: DataTypes.JSONB, allowNull: false }
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['tenantId', 'number'], name: 'Invoice_tenantId_number_key' }]
});

export default Invoice;
