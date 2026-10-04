import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const OrderItem = sequelize.define('OrderItem', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  productId: { type: DataTypes.TEXT },
  type: { type: DataTypes.TEXT, allowNull: false },
  nameEn: { type: DataTypes.TEXT },
  nameHi: { type: DataTypes.TEXT },
  price: { type: DataTypes.DOUBLE },
  qty: { type: DataTypes.INTEGER, allowNull: false },
  catName: { type: DataTypes.TEXT },
  subcatName: { type: DataTypes.TEXT },
  attachmentUrl: { type: DataTypes.TEXT },
  orderId: { type: DataTypes.TEXT, allowNull: false }
}, { timestamps: false });

export default OrderItem;
