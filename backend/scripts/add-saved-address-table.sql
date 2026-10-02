-- New table (issue #112); idempotent, safe to run twice.
CREATE TABLE IF NOT EXISTS "SavedAddress" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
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
CREATE INDEX IF NOT EXISTS "savedaddress_user_idx" ON "SavedAddress" ("userId");
