// Platform administrators run CircumUniverse itself (tenants, plans, support).
// They are named by PLATFORM_ADMIN_EMAILS (comma-separated) in the deployment
// environment, so no database edit or hardcoded person is involved, and a
// verified email is required. Being a platform admin gives NO access to any
// tenant's data: that needs an explicit, time-limited support grant.
const adminEmails = () => (process.env.PLATFORM_ADMIN_EMAILS || '')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

export const isPlatformAdmin = (user) =>
  !!user && user.isVerified === true && typeof user.email === 'string' && adminEmails().includes(user.email.toLowerCase());

export const MAX_SUPPORT_GRANT_HOURS = 24;
