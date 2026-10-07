import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const SavedAddress = sequelize.define('SavedAddress', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  label: { type: DataTypes.TEXT },
  name: { type: DataTypes.TEXT, allowNull: false },
  mobile: { type: DataTypes.TEXT, allowNull: false },
  country: { type: DataTypes.TEXT, allowNull: false },
  stateCode: { type: DataTypes.TEXT },
  city: { type: DataTypes.TEXT, allowNull: false },
  pincode: { type: DataTypes.TEXT, allowNull: false },
  address: { type: DataTypes.TEXT, allowNull: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { timestamps: false });

export default SavedAddress;
