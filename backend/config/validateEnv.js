const ALWAYS_REQUIRED = ['JWT_SECRET'];

// In production the app can't work without these: DATABASE_URL (else it
// silently falls back to a localhost DB), Supabase Storage (attachment
// uploads), and Razorpay keys (config/razorpay.js only throws lazily, on the
// first payment attempt).
const PRODUCTION_REQUIRED = [
  'DATABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
];

// Missing SMTP only degrades OTP delivery (sendEmail falls back to a console
// log), so warn instead of refusing to boot.
const PRODUCTION_WARN = ['SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'];

const isMissing = (env, key) => !env[key] || !String(env[key]).trim();

export const validateEnv = (env = process.env) => {
  const isProd = env.NODE_ENV === 'production';
  const required = isProd ? [...ALWAYS_REQUIRED, ...PRODUCTION_REQUIRED] : ALWAYS_REQUIRED;
  const missing = required.filter((key) => isMissing(env, key));
  const warnings = isProd ? PRODUCTION_WARN.filter((key) => isMissing(env, key)) : [];
  return { missing, warnings };
};

// Called once from server.js at boot. Exits non-zero so the host (Render)
// marks the deploy failed and keeps the previous healthy one serving.
export const assertEnv = (env = process.env) => {
  const { missing, warnings } = validateEnv(env);
  if (warnings.length) {
    console.warn(`⚠️  Optional env vars not set: ${warnings.join(', ')}`);
  }
  if (missing.length) {
    console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
};
