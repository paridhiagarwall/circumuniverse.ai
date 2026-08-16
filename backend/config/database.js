import { Sequelize } from 'sequelize';

const sequelize = new Sequelize('sne_platform', 'paridhiagarwal', '', {
  host: '127.0.0.1',
  dialect: 'postgres',
  logging: false, // Set to console.log to see SQL queries
  define: {
    freezeTableName: true, // Don't pluralize table names
    timestamps: false // We will handle createdAt/updatedAt manually or configure them per model
  }
});

export default sequelize;
