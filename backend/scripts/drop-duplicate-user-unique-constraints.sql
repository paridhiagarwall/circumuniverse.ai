-- One-off cleanup: the "User" table accumulated 3 redundant duplicate UNIQUE
-- constraints each on email and phone (User_email_key1/2/3,
-- User_phone_key1/2/3), on top of the one already declared in schema.sql
-- (User_email_key, User_phone_key). Likely drift from repeated
-- sequelize.sync({ alter: true }) runs at some point in this project's
-- history, each adding another constraint instead of recognizing the
-- existing one. Purely redundant — no behavior or data changes from
-- dropping the extras, just less index bloat. schema.sql already only
-- ever declared one of each, so this brings the live database back in
-- line with it rather than changing what schema.sql itself says.
--
-- Safe to run more than once (IF EXISTS on every statement).

ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_email_key1";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_email_key2";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_email_key3";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_phone_key1";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_phone_key2";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_phone_key3";
