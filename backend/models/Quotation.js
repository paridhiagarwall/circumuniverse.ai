import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Immutable version history for a custom OrderItem's price. Rows are never edited
// or deleted — a revision creates a new row (see quotationController.js), and status
// transitions (Accepted/Rejected/Expired/Superseded) are the only in-place updates.
const Quotation = sequelize.define('Quotation', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  orderId: { type: DataTypes.TEXT, allowNull: false },
  orderItemId: { type: DataTypes.TEXT, allowNull: false },
  version: { type: DataTypes.INTEGER, allowNull: false },
  quotedAmount: { type: DataTypes.DOUBLE, allowNull: false },
  adminNote: { type: DataTypes.TEXT },
  quotedByUserId: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'Provided' },
  previousQuotationId: { type: DataTypes.TEXT },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  respondedAt: { type: DataTypes.DATE },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
  indexes: [
    { unique: true, fields: ['orderItemId', 'version'], name: 'quotation_item_version_unique' }
  ]
});

export default Quotation;
