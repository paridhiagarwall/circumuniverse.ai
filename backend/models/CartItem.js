import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

const CartItem = sequelize.define('CartItem', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  productId: { type: DataTypes.TEXT },
  type: { type: DataTypes.TEXT, defaultValue: 'product' },
  nameEn: { type: DataTypes.TEXT },
  nameHi: { type: DataTypes.TEXT },
  price: { type: DataTypes.DOUBLE },
  qty: { type: DataTypes.INTEGER, allowNull: false },
  // Vestigial: the cart is now one combined list, not split by order type —
  // order type is chosen at checkout, not per cart item. Frontend always
  // writes 'now' here; kept (not dropped) only because the column is
  // NOT NULL and dropping it would need a prod migration this redesign
  // doesn't otherwise require. Nothing reads this field's value anymore.
  orderType: { type: DataTypes.TEXT, allowNull: false },
  attachmentUrl: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default CartItem;
