-- Circumly thumbs up/down feedback. sync() would also create this table on
-- boot, but run it explicitly first so the column types are the intended ones
-- (TIMESTAMPTZ, matching Sequelize's DataTypes.DATE — see add-session-table.sql).
-- Idempotent: safe to run twice.
CREATE TABLE IF NOT EXISTS "CircumlyFeedback" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "rating" TEXT NOT NULL,
  "comment" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
