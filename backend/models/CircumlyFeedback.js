import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { tenantColumn } from './tenantColumn.js';

// A customer's thumbs up/down on a Circumly conversation, plus an optional
// comment — the only way to learn whether the assistant is actually helping.
const CircumlyFeedback = sequelize.define('CircumlyFeedback', {
  tenantId: tenantColumn,
  id: { type: DataTypes.TEXT, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.TEXT, allowNull: false },
  rating: { type: DataTypes.TEXT, allowNull: false }, // 'good' | 'bad'
  comment: { type: DataTypes.TEXT },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
});

export default CircumlyFeedback;
