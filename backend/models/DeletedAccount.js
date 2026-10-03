import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// Marker left when an account is deleted (issue #96). The user row is
// anonymised, not removed, because orders and invoices must be kept; this
// records when that retained data may finally be purged.
const DeletedAccount = sequelize.define('DeletedAccount', {
  userId: { type: DataTypes.TEXT, primaryKey: true },
  deletedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  purgeAfter: { type: DataTypes.DATE, allowNull: false }
}, { timestamps: false });

export default DeletedAccount;
