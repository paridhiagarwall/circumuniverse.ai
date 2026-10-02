-- Postgres never auto-indexes a foreign key column (only the primary key and
-- explicit UNIQUE constraints get one) — every FK in this schema had none,
-- despite Order/OrderItem/Timeline/CartItem/Quotation being queried by
-- userId/orderId constantly (issue #136). Every index below is backed by a
-- real query in the controllers, not a guess:
--
--   Order(userId, createdAt)     getOrders: where userId, order by createdAt DESC
--   CartItem(userId, createdAt)  GET /cart: where userId, order by createdAt DESC
--   OrderItem(orderId)           getOrderById/getOrders join on every order view
--   Timeline(orderId)            same — joined on every order view
--   Quotation(orderId)           orderController's cancel/reschedule flows
--   Quotation(orderItemId)       quotationController's per-item lifecycle
--   Session(userId)              listSessions, revokeAllSessions
--   CircumlyFeedback(userId)     addFeedbackComment's ownership check
--   Product(categoryId)          getProducts' category filter
--   Product(subcategoryId)       getProducts' subcategory filter (issue #103)
--   Subcategory(categoryId)      getCategories' nested include
--
-- Compound (userId, createdAt) indexes serve both the WHERE and the ORDER BY
-- of their one real query in a single index scan, not two separate ones.
-- Idempotent: safe to run twice.
CREATE INDEX IF NOT EXISTS "order_user_created_idx" ON "Order" ("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "cartitem_user_created_idx" ON "CartItem" ("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "orderitem_order_idx" ON "OrderItem" ("orderId");
CREATE INDEX IF NOT EXISTS "timeline_order_idx" ON "Timeline" ("orderId");
CREATE INDEX IF NOT EXISTS "quotation_order_idx" ON "Quotation" ("orderId");
CREATE INDEX IF NOT EXISTS "quotation_orderitem_idx" ON "Quotation" ("orderItemId");
CREATE INDEX IF NOT EXISTS "session_user_idx" ON "Session" ("userId");
CREATE INDEX IF NOT EXISTS "circumlyfeedback_user_idx" ON "CircumlyFeedback" ("userId");
CREATE INDEX IF NOT EXISTS "product_category_idx" ON "Product" ("categoryId");
CREATE INDEX IF NOT EXISTS "product_subcategory_idx" ON "Product" ("subcategoryId");
CREATE INDEX IF NOT EXISTS "subcategory_category_idx" ON "Subcategory" ("categoryId");
