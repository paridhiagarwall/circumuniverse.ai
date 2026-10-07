import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A business this workspace buys from. Private to the workspace: no customer-
// facing route ever returns it.
const Supplier = sequelize.define('Supplier', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.TEXT, allowNull: false },
  contactName: { type: DataTypes.TEXT },
  phone: { type: DataTypes.TEXT },
  email: { type: DataTypes.TEXT },
  address: { type: DataTypes.TEXT },
  gstin: { type: DataTypes.TEXT },
  notes: { type: DataTypes.TEXT },
  // active | inactive
  status: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'active' },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { timestamps: false });

export default Supplier;
