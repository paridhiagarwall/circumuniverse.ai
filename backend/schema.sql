CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- Trigram matching, for GIN indexes on Product's search columns (see the
-- indexes right after that table below) — speeds up ILIKE '%keyword%' in
-- productController.js's getProducts, which a plain btree can't help with.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DROP TABLE IF EXISTS "AdminAuditLog" CASCADE;
DROP TABLE IF EXISTS "CircumlyFeedback" CASCADE;
DROP TABLE IF EXISTS "Session" CASCADE;
DROP TABLE IF EXISTS "CartItem" CASCADE;
DROP TABLE IF EXISTS "OrderMessage" CASCADE;
DROP TABLE IF EXISTS "ProductPriceTier" CASCADE;
DROP TABLE IF EXISTS "StockMovement" CASCADE;
DROP TABLE IF EXISTS "ProductStock" CASCADE;
DROP TABLE IF EXISTS "PushSubscription" CASCADE;
DROP TABLE IF EXISTS "DeletedAccount" CASCADE;
DROP TABLE IF EXISTS "OrderCharge" CASCADE;
DROP TABLE IF EXISTS "CreditNote" CASCADE;
DROP TABLE IF EXISTS "ProductTax" CASCADE;
DROP TABLE IF EXISTS "Invoice" CASCADE;
DROP TABLE IF EXISTS "InvoiceCounter" CASCADE;
DROP TABLE IF EXISTS "AppSetting" CASCADE;
DROP TABLE IF EXISTS "WishlistItem" CASCADE;
DROP TABLE IF EXISTS "SavedAddress" CASCADE;
DROP TABLE IF EXISTS "Review" CASCADE;
DROP TABLE IF EXISTS "Timeline" CASCADE;
DROP TABLE IF EXISTS "OrderItem" CASCADE;
DROP TABLE IF EXISTS "Order" CASCADE;
DROP TABLE IF EXISTS "ProductSpec" CASCADE;
DROP TABLE IF EXISTS "Product" CASCADE;
DROP TABLE IF EXISTS "Subcategory" CASCADE;
DROP TABLE IF EXISTS "Category" CASCADE;
DROP TABLE IF EXISTS "ProductAttributeValue" CASCADE;
DROP TABLE IF EXISTS "ProductAttributeDefinition" CASCADE;
DROP TABLE IF EXISTS "CustomerProfile" CASCADE;
DROP TABLE IF EXISTS "CustomerGroup" CASCADE;
DROP TABLE IF EXISTS "SupplierProduct" CASCADE;
DROP TABLE IF EXISTS "Supplier" CASCADE;
DROP TABLE IF EXISTS "CustomerPrice" CASCADE;
DROP TABLE IF EXISTS "Payment" CASCADE;
DROP TABLE IF EXISTS "SupportAccessGrant" CASCADE;
DROP TABLE IF EXISTS "BillingEvent" CASCADE;
DROP TABLE IF EXISTS "UsageRecord" CASCADE;
DROP TABLE IF EXISTS "Subscription" CASCADE;
DROP TABLE IF EXISTS "Plan" CASCADE;
DROP TABLE IF EXISTS "TenantMembership" CASCADE;
DROP TABLE IF EXISTS "TenantRole" CASCADE;
DROP TABLE IF EXISTS "User" CASCADE;
DROP TABLE IF EXISTS "Tenant" CASCADE;

CREATE TABLE "Tenant" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "industryTemplate" TEXT,
  "country" TEXT NOT NULL DEFAULT 'IN',
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  "brand" JSONB,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

INSERT INTO "Tenant" ("id", "slug", "name", "status") VALUES ('00000000-0000-0000-0000-000000000001', 'sne', 'SNE', 'active');

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "name" TEXT NOT NULL,
  "phone" TEXT UNIQUE NOT NULL,
  -- ISO 3166-1 alpha-2 of the country `phone` was validated against.
  "phoneCountry" TEXT NOT NULL DEFAULT 'IN',
  "email" TEXT UNIQUE NOT NULL,
  "password" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'user',
  "companyName" TEXT,
  "gstNumber" TEXT,
  "businessType" TEXT,
  "address" JSONB,
  "notificationPrefs" JSONB,
  "isVerified" BOOLEAN NOT NULL DEFAULT false,
  -- Bumped on password change/reset to invalidate any JWTs issued before that point.
  "tokenVersion" INTEGER NOT NULL DEFAULT 0,
  -- bcrypt hash of the current one-time code (email verify or password reset).
  -- Null when no code is outstanding or after it's been consumed.
  "otpHash" TEXT,
  "otpExpiresAt" TIMESTAMPTZ,
  "otpPurpose" TEXT,
  "otpAttempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE "TenantRole" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "name")
);

CREATE TABLE "TenantMembership" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "role" TEXT NOT NULL DEFAULT 'customer',
  "roleId" TEXT REFERENCES "TenantRole"("id"),
  "status" TEXT NOT NULL DEFAULT 'active',
  "joinedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("userId", "tenantId")
);

CREATE TABLE "Plan" (
  "key" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "limits" JSONB NOT NULL DEFAULT '{}',
  "priceMonthly" INTEGER,
  "trialDays" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "Subscription" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL UNIQUE REFERENCES "Tenant"("id"),
  "planKey" TEXT NOT NULL REFERENCES "Plan"("key"),
  "status" TEXT NOT NULL DEFAULT 'trial',
  "trialEndsAt" TIMESTAMPTZ,
  "currentPeriodEnd" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE "UsageRecord" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "metric" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "meta" JSONB,
  "createdAt" TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX "UsageRecord_tenant_metric_idx" ON "UsageRecord" ("tenantId", "metric", "createdAt");

CREATE TABLE "BillingEvent" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "type" TEXT NOT NULL,
  "payload" JSONB,
  "actor" TEXT,
  "createdAt" TIMESTAMPTZ DEFAULT now()
);

INSERT INTO "Plan" ("key", "name", "limits", "trialDays", "active") VALUES
  ('internal', 'Internal', '{"maxUsers":null,"maxProducts":null,"maxCustomers":null,"maxOrdersPerMonth":null,"aiRequestsPerMonth":null,"storageMb":null,"bulkImport":true}', 0, false),
  ('trial', 'Free trial', '{"maxUsers":3,"maxProducts":100,"maxCustomers":100,"maxOrdersPerMonth":100,"aiRequestsPerMonth":50,"storageMb":200,"bulkImport":true}', 14, true),
  ('starter', 'Starter', '{"maxUsers":5,"maxProducts":500,"maxCustomers":500,"maxOrdersPerMonth":500,"aiRequestsPerMonth":300,"storageMb":1000,"bulkImport":true}', 0, true),
  ('growth', 'Growth', '{"maxUsers":20,"maxProducts":5000,"maxCustomers":5000,"maxOrdersPerMonth":5000,"aiRequestsPerMonth":3000,"storageMb":10000,"bulkImport":true}', 0, true);

INSERT INTO "Subscription" ("id", "tenantId", "planKey", "status") VALUES (gen_random_uuid()::text, '00000000-0000-0000-0000-000000000001', 'internal', 'active');

CREATE TABLE "SupportAccessGrant" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "platformUserId" TEXT NOT NULL REFERENCES "User"("id"),
  "reason" TEXT NOT NULL,
  "grantedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "revokedAt" TIMESTAMPTZ
);

CREATE TABLE "Category" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "slug" TEXT NOT NULL,
  "nameEn" TEXT NOT NULL,
  "nameHi" TEXT NOT NULL,
  "icon" TEXT,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE ("tenantId", "slug")
);

CREATE TABLE "Subcategory" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "slug" TEXT NOT NULL,
  "nameEn" TEXT NOT NULL,
  "nameHi" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL REFERENCES "Category"("id") ON DELETE CASCADE,
  UNIQUE ("tenantId", "slug")
);

CREATE TABLE "Product" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "slug" TEXT NOT NULL,
  "nameEn" TEXT NOT NULL,
  "nameHi" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL REFERENCES "Category"("id"),
  "subcategoryId" TEXT NOT NULL REFERENCES "Subcategory"("id"),
  "price" DOUBLE PRECISION NOT NULL,
  "unitEn" TEXT NOT NULL DEFAULT 'piece',
  "unitHi" TEXT NOT NULL DEFAULT 'पीस',
  "image" TEXT,
  "inStock" BOOLEAN NOT NULL DEFAULT true,
  "brand" TEXT,
  "detailsEn" TEXT,
  "detailsHi" TEXT,
  "mrp" DOUBLE PRECISION,
  "sku" TEXT,
  "minOrder" INTEGER DEFAULT 1,
  "ordersCount" INTEGER NOT NULL DEFAULT 0,
  "deletedAt" TIMESTAMPTZ, -- soft-delete: NULL = active, set = hidden everywhere but the row (and any OrderItem.productId pointing at it) still resolves
  -- See backend/scripts/add-product-type-column.sql — same column, kept here
  -- too so a fresh database built from this file has it from the start. A
  -- 'service' never gets a ProductStock row and skips stock UI/validation.
  "type" TEXT NOT NULL DEFAULT 'product' CHECK ("type" IN ('product', 'service')),
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE ("tenantId", "slug")
);

-- See backend/scripts/add-product-search-trigram-indexes.sql — same indexes,
-- kept here too so a fresh database built from this file has them from the start.
CREATE INDEX "product_name_en_trgm_idx" ON "Product" USING gin ("nameEn" gin_trgm_ops);
CREATE INDEX "product_name_hi_trgm_idx" ON "Product" USING gin ("nameHi" gin_trgm_ops);
CREATE INDEX "product_brand_trgm_idx" ON "Product" USING gin ("brand" gin_trgm_ops);

CREATE TABLE "ProductSpec" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "keyEn" TEXT,
  "keyHi" TEXT,
  "valEn" TEXT,
  "valHi" TEXT,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE
);

CREATE TABLE "Order" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "orderType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'Pending',
  "statusHi" TEXT NOT NULL DEFAULT 'लंबित',
  "total" DOUBLE PRECISION NOT NULL,
  "advance" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "gstAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "paymentStatus" TEXT NOT NULL DEFAULT 'Payment Due',
  "paymentStatusHi" TEXT NOT NULL DEFAULT 'भुगतान बाकी',
  "paymentMethod" TEXT,
  "gstNumber" TEXT,
  "deliveryDate" TEXT, -- dispatch date; see Order.js comment
  "shippingAddress" JSONB,
  "idempotencyKey" TEXT,
  "razorpayOrderId" TEXT,
  "razorpayPaymentId" TEXT,
  "rescheduleCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  -- Idempotency is per-user, not global: two different users independently generating
  -- the same key must not collide (a bare UNIQUE("idempotencyKey") did exactly that).
  UNIQUE ("userId", "idempotencyKey")
);

CREATE TABLE "Payment" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL DEFAULT 'razorpay',
  "providerOrderId" TEXT,
  "providerPaymentId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'captured',
  "source" TEXT NOT NULL DEFAULT 'verify',
  "note" TEXT,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "provider", "providerPaymentId")
);
CREATE INDEX "Payment_orderId_idx" ON "Payment" ("orderId");

CREATE TABLE "CustomerPrice" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "unitPrice" DOUBLE PRECISION NOT NULL,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "userId", "productId")
);

CREATE TABLE "Supplier" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "contactName" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "address" TEXT,
  "gstin" TEXT,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE "SupplierProduct" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "supplierId" TEXT NOT NULL REFERENCES "Supplier"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "supplierSku" TEXT,
  "costPrice" DOUBLE PRECISION,
  UNIQUE ("tenantId", "supplierId", "productId")
);

CREATE TABLE "CustomerGroup" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("discountPercent" >= 0 AND "discountPercent" <= 50),
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "name")
);

CREATE TABLE "CustomerProfile" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "paymentTermsDays" INTEGER,
  "creditLimit" DOUBLE PRECISION,
  "notes" TEXT,
  "groupId" TEXT REFERENCES "CustomerGroup"("id") ON DELETE SET NULL,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE "ProductAttributeDefinition" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "key" TEXT NOT NULL,
  "labelEn" TEXT NOT NULL,
  "labelHi" TEXT,
  "type" TEXT NOT NULL DEFAULT 'text',
  "options" JSONB,
  "required" BOOLEAN NOT NULL DEFAULT false,
  "visible" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  UNIQUE ("tenantId", "key")
);

CREATE TABLE "ProductAttributeValue" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "definitionId" TEXT NOT NULL REFERENCES "ProductAttributeDefinition"("id") ON DELETE CASCADE,
  "value" TEXT NOT NULL,
  UNIQUE ("productId", "definitionId")
);
CREATE INDEX "ProductAttributeValue_definition_value_idx" ON "ProductAttributeValue" ("definitionId", "value");

CREATE TABLE "OrderItem" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "productId" TEXT, -- Nullable for custom items
  "type" TEXT NOT NULL,
  "nameEn" TEXT,
  "nameHi" TEXT,
  "price" DOUBLE PRECISION,
  "qty" INTEGER NOT NULL,
  "catName" TEXT,
  "subcatName" TEXT,
  "attachmentUrl" TEXT, -- custom-requirement attachment (photo/PDF), carried over from CartItem
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE
);

CREATE TABLE "Timeline" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "status" TEXT,
  "label" TEXT,
  "labelHi" TEXT,
  "done" BOOLEAN NOT NULL DEFAULT false,
  "date" TEXT,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE
);

CREATE TABLE "Quotation" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
  "orderItemId" TEXT NOT NULL REFERENCES "OrderItem"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "quotedAmount" DOUBLE PRECISION NOT NULL, -- per-unit price; must be > 0
  "adminNote" TEXT,
  "quotedByUserId" TEXT NOT NULL REFERENCES "User"("id"),
  "status" TEXT NOT NULL DEFAULT 'Provided', -- Provided | Accepted | Rejected | Expired | Superseded
  "previousQuotationId" TEXT REFERENCES "Quotation"("id"),
  "expiresAt" TIMESTAMP NOT NULL, -- createdAt + 7 days
  "respondedAt" TIMESTAMP,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE ("orderItemId", "version")
);

CREATE TABLE "CartItem" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT,
  "type" TEXT NOT NULL DEFAULT 'product',
  "nameEn" TEXT,
  "nameHi" TEXT,
  "price" DOUBLE PRECISION,
  "qty" INTEGER NOT NULL,
  "orderType" TEXT NOT NULL,
  "attachmentUrl" TEXT, -- custom-requirement attachment (photo/PDF)
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- One row per issued JWT (see authController.js generateToken's sessionId
-- claim) — lets a user see and revoke a single device/browser instead of
-- only the all-or-nothing tokenVersion bump on password change.
CREATE TABLE "Session" (
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "userAgent" TEXT,
  "ip" TEXT,
  "lastActiveAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "revokedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Circumly thumbs up/down feedback (see CircumlyFeedback.js).
CREATE TABLE "CircumlyFeedback" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "rating" TEXT NOT NULL,
  "comment" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Records every destructive admin action (see AdminAuditLog.js). No
-- ON DELETE CASCADE on adminId on purpose — the log must survive even if the
-- admin account that performed the action is later removed.
CREATE TABLE "AdminAuditLog" (
  "tenantId" TEXT DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "adminId" TEXT NOT NULL REFERENCES "User"("id"),
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE "WishlistItem" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("userId", "productId")
);

CREATE TABLE "SavedAddress" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "label" TEXT,
  "name" TEXT NOT NULL,
  "mobile" TEXT NOT NULL,
  "country" TEXT NOT NULL,
  "stateCode" TEXT,
  "city" TEXT NOT NULL,
  "pincode" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "savedaddress_user_idx" ON "SavedAddress" ("userId");
CREATE TABLE "Review" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "comment" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("userId", "productId")
);

CREATE INDEX "review_product_idx" ON "Review" ("productId");

CREATE TABLE "OrderMessage" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
  "senderId" TEXT NOT NULL REFERENCES "User"("id"),
  "senderRole" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "ordermessage_order_idx" ON "OrderMessage" ("orderId", "createdAt");

CREATE TABLE "AppSetting" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("tenantId", "key")
);

CREATE TABLE "ProductTax" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE,
  "hsnCode" TEXT NOT NULL
);

CREATE TABLE "ProductPriceTier" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "minQty" INTEGER NOT NULL CHECK ("minQty" >= 2),
  "unitPrice" DOUBLE PRECISION NOT NULL CHECK ("unitPrice" > 0),
  PRIMARY KEY ("productId", "minQty")
);

CREATE TABLE "ProductStock" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE,
  "quantity" INTEGER NOT NULL CHECK ("quantity" >= 0),
  "lowStockThreshold" INTEGER CHECK ("lowStockThreshold" >= 0)
);

CREATE TABLE "StockMovement" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "productId" TEXT NOT NULL,
  "orderId" TEXT,
  "delta" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "stockmovement_order_idx" ON "StockMovement" ("orderId");
CREATE INDEX "stockmovement_product_idx" ON "StockMovement" ("productId", "createdAt");

CREATE TABLE "PushSubscription" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "endpoint" TEXT NOT NULL UNIQUE,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "pushsubscription_user_idx" ON "PushSubscription" ("userId");

CREATE TABLE "DeletedAccount" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "deletedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "purgeAfter" TIMESTAMPTZ NOT NULL
);

CREATE TABLE "OrderCharge" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "orderId" TEXT PRIMARY KEY REFERENCES "Order"("id") ON DELETE CASCADE,
  "freight" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE "InvoiceCounter" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "kind" TEXT NOT NULL,
  "fy" TEXT NOT NULL,
  "last" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("tenantId", "kind", "fy")
);

CREATE TABLE "Invoice" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "orderId" TEXT NOT NULL UNIQUE REFERENCES "Order"("id") ON DELETE CASCADE,
  "number" TEXT NOT NULL,
  "issuedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "seller" JSONB NOT NULL,
  "buyer" JSONB NOT NULL,
  "lines" JSONB NOT NULL,
  "tax" JSONB NOT NULL,
  UNIQUE ("tenantId", "number")
);

CREATE TABLE "CreditNote" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "invoiceId" TEXT NOT NULL REFERENCES "Invoice"("id") ON DELETE CASCADE,
  "orderId" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "issuedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "invoiceNumber" TEXT NOT NULL,
  "invoiceDate" TIMESTAMPTZ NOT NULL,
  "seller" JSONB NOT NULL,
  "buyer" JSONB NOT NULL,
  "reason" TEXT NOT NULL,
  "tax" JSONB NOT NULL,
  UNIQUE ("tenantId", "number")
);

CREATE INDEX "creditnote_order_idx" ON "CreditNote" ("orderId");

CREATE INDEX "adminauditlog_created_idx" ON "AdminAuditLog" ("createdAt" DESC);

-- See backend/scripts/add-missing-foreign-key-indexes.sql — same indexes,
-- kept here too so a fresh database built from this file has them from the
-- start. Postgres never auto-indexes a foreign key column; every one here is
-- backed by a real query in the controllers (see that script's comment).
CREATE INDEX "order_user_created_idx" ON "Order" ("userId", "createdAt" DESC);
CREATE INDEX "cartitem_user_created_idx" ON "CartItem" ("userId", "createdAt" DESC);
CREATE INDEX "orderitem_order_idx" ON "OrderItem" ("orderId");
CREATE INDEX "timeline_order_idx" ON "Timeline" ("orderId");
CREATE INDEX "quotation_order_idx" ON "Quotation" ("orderId");
CREATE INDEX "quotation_orderitem_idx" ON "Quotation" ("orderItemId");
CREATE INDEX "session_user_idx" ON "Session" ("userId");
CREATE INDEX "circumlyfeedback_user_idx" ON "CircumlyFeedback" ("userId");
CREATE INDEX "product_category_idx" ON "Product" ("categoryId");
CREATE INDEX "product_subcategory_idx" ON "Product" ("subcategoryId");
CREATE INDEX "subcategory_category_idx" ON "Subcategory" ("categoryId");
