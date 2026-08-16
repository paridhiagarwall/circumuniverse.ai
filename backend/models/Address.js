import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Address = sequelize.define('Address', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  street: { type: DataTypes.TEXT },
  city: { type: DataTypes.TEXT },
  state: { type: DataTypes.TEXT },
  pincode: { type: DataTypes.TEXT },
  isDefault: { type: DataTypes.BOOLEAN, defaultValue: false },
  userId: { type: DataTypes.TEXT, allowNull: false }
}, { timestamps: false });

export default Address;
