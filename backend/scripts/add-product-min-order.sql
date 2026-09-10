-- backend/models/Product.js now declares minOrder (INTEGER, default 1), but
-- prod runs sequelize.sync({ alter: false }), so it will NOT auto-add this
-- column. Run this against prod BEFORE deploying the commit that adds the
-- minOrder field to the model, or every Product query breaks in prod
-- (Sequelize will SELECT/INSERT a column that doesn't exist yet).
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "minOrder" INTEGER DEFAULT 1;
