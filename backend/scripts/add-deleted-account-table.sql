-- New table: marker for anonymised (deleted) accounts (issue #96); idempotent.
CREATE TABLE IF NOT EXISTS "DeletedAccount" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "deletedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "purgeAfter" TIMESTAMPTZ NOT NULL
);
