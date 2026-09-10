-- backend/models/User.js now declares notificationPrefs (JSONB), but prod
-- runs sequelize.sync({ alter: false }), so it will NOT auto-add this
-- column. Run this against prod BEFORE deploying the commit that adds
-- notificationPrefs to the User model, or every authenticated request
-- breaks in prod (User rows are read on essentially every request —
-- login, getMe, any protected route — a far larger blast radius than the
-- earlier Product.minOrder gap, which only affected Product queries).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notificationPrefs" JSONB;
