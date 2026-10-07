import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// One running sequence per document kind (INV, CN) per financial year.
const InvoiceCounter = sequelize.define('InvoiceCounter', {
  // Each tenant runs its own gap-free sequence: primary key (kind, fy, tenantId).
  kind: { type: DataTypes.TEXT, primaryKey: true },
  fy: { type: DataTypes.TEXT, primaryKey: true },
  tenantId: { ...tenantColumn, primaryKey: true },
  last: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, { timestamps: false });

export default InvoiceCounter;
