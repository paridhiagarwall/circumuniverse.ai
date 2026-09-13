-- backend/models/Order.js now declares rescheduleCount (INTEGER, default 0),
-- but prod runs sequelize.sync({ alter: false }), so it will NOT auto-add
-- this column. Run this against prod BEFORE deploying the commit that adds
-- the combined-cart / Order Now / Schedule for Later redesign, or every
-- Order query breaks in prod — same class of issue as
-- add-product-min-order.sql and add-order-razorpay-columns.sql before it.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "rescheduleCount" INTEGER NOT NULL DEFAULT 0;

-- 'Bank Transfer' is a removed concept (legacy manual-payment option) —
-- this DB-level default predates it being dropped from the model and would
-- otherwise silently mislabel any order created via a raw INSERT that
-- omits paymentMethod. Harmless to run even if already dropped.
ALTER TABLE "Order" ALTER COLUMN "paymentMethod" DROP DEFAULT;
