import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Tax document reversing (part of) an issued invoice after a refund (#95).
// Like Invoice it is an immutable snapshot; it references the original
// invoice number and date as the law requires.
const CreditNote = sequelize.define('CreditNote', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  invoiceId: { type: DataTypes.TEXT, allowNull: false },
  orderId: { type: DataTypes.TEXT, allowNull: false },
  number: { type: DataTypes.TEXT, allowNull: false },
  issuedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  invoiceNumber: { type: DataTypes.TEXT, allowNull: false },
  invoiceDate: { type: DataTypes.DATE, allowNull: false },
  seller: { type: DataTypes.JSONB, allowNull: false },
  buyer: { type: DataTypes.JSONB, allowNull: false },
  reason: { type: DataTypes.TEXT, allowNull: false },
  tax: { type: DataTypes.JSONB, allowNull: false }
}, {
  timestamps: false,
  indexes: [{ unique: true, fields: ['tenantId', 'number'], name: 'CreditNote_tenantId_number_key' }]
});

export default CreditNote;
