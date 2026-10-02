-- New table (issue #101); sync() would create it on its own, but run
-- explicitly like every other migration here so column types are the intended
-- ones. Idempotent: safe to run twice.
CREATE TABLE IF NOT EXISTS "WishlistItem" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("userId", "productId")
);
