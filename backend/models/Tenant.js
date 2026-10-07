import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

// One row per independent business using the platform. Everything a business
// owns (catalogue, orders, invoices, settings, ...) carries its id.
const Tenant = sequelize.define('Tenant', {
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  slug: { type: DataTypes.TEXT, allowNull: false, unique: true },
  name: { type: DataTypes.TEXT, allowNull: false },
  // trial | active | suspended | closed
  status: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'active' },
  // Which industry template the workspace was created from (null = none).
  industryTemplate: { type: DataTypes.TEXT },
  country: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'IN' },
  currency: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'INR' },
  timezone: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'Asia/Kolkata' },
  // { tagline, primaryColor, logoUrl } — see utils/brand.js
  brand: { type: DataTypes.JSONB },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
});

export default Tenant;
