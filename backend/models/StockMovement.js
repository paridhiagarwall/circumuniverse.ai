import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Ledger of every change to a tracked product's quantity: -n when an order
// takes stock, +n when a cancelled order gives it back, +/-n for an admin
// adjustment. Also what keeps a cancellation from restocking twice.
const StockMovement = sequelize.define('StockMovement', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  productId: { type: DataTypes.TEXT, allowNull: false },
  orderId: { type: DataTypes.TEXT },
  delta: { type: DataTypes.INTEGER, allowNull: false },
  reason: { type: DataTypes.TEXT, allowNull: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default StockMovement;
