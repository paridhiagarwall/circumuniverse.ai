-- backend/models/Order.js now declares razorpayOrderId/razorpayPaymentId
-- (TEXT, nullable), but prod runs sequelize.sync({ alter: false }), so it
-- will NOT auto-add these columns. Run this against prod BEFORE deploying
-- the commit that adds the Razorpay integration, or every Order query
-- breaks in prod (Sequelize will SELECT/INSERT columns that don't exist yet)
-- — same class of issue as add-product-min-order.sql.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "razorpayOrderId" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "razorpayPaymentId" TEXT;
