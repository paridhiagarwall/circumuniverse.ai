import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// One running sequence per document kind (INV, CN) per financial year.
const InvoiceCounter = sequelize.define('InvoiceCounter', {
  kind: { type: DataTypes.TEXT, primaryKey: true },
  fy: { type: DataTypes.TEXT, primaryKey: true },
  last: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, { timestamps: false });

export default InvoiceCounter;
