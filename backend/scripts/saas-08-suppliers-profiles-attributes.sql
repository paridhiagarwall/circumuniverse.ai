-- Phase 4b: suppliers, customer profiles and configurable product attributes.
-- Four independent additions, each private to its workspace. Attributes replace
-- adding industry-specific columns to Product: definitions are per workspace,
-- products store values. Idempotent. Rollback: drop the tables.

CREATE TABLE IF NOT EXISTS "Supplier" (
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

CREATE TABLE IF NOT EXISTS "SupplierProduct" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "supplierId" TEXT NOT NULL REFERENCES "Supplier"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "supplierSku" TEXT,
  "costPrice" DOUBLE PRECISION,
  UNIQUE ("tenantId", "supplierId", "productId")
);

CREATE TABLE IF NOT EXISTS "CustomerProfile" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "paymentTermsDays" INTEGER,
  "creditLimit" DOUBLE PRECISION,
  "notes" TEXT,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ProductAttributeDefinition" (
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

CREATE TABLE IF NOT EXISTS "ProductAttributeValue" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "definitionId" TEXT NOT NULL REFERENCES "ProductAttributeDefinition"("id") ON DELETE CASCADE,
  "value" TEXT NOT NULL,
  UNIQUE ("productId", "definitionId")
);
CREATE INDEX IF NOT EXISTS "ProductAttributeValue_definition_value_idx" ON "ProductAttributeValue" ("definitionId", "value");

