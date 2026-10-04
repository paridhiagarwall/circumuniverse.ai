import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// Freight and repeat-customer discount frozen at order placement (issues #164,
// #115). A separate table rather than Order columns: no ALTER on a live table.
// Orders placed before these features simply have no row, which means 0 / 0.
const OrderCharge = sequelize.define('OrderCharge', {
  tenantId: tenantColumn,
  orderId: { type: DataTypes.TEXT, primaryKey: true },
  freight: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 0 },
  discountPercent: { type: DataTypes.DOUBLE, allowNull: false, defaultValue: 0 }
}, { timestamps: false });

export default OrderCharge;
