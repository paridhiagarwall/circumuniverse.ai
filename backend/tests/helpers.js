import request from 'supertest';
import app from '../app.js';
import jwt from 'jsonwebtoken';
import { User, Category, Subcategory, Product, Tenant, TenantMembership, Session, Subscription } from '../models/index.js';

let counter = 0;
const uniq = () => `${Date.now()}${process.hrtime.bigint()}${counter++}`;

export const STRONG_PASSWORD = 'Str0ng!Passw0rd';

// Creates a user through the real /register endpoint (so password hashing / phone
// validation / uniqueness checks all run exactly as they do for a real signup), then
// promotes to admin directly via the model when requested (no API surface for that).
export const createUser = async ({ role = 'user', password = STRONG_PASSWORD, phone } = {}) => {
  const id = uniq();
  const email = `user_${id}@example.com`;
  const phoneNum = phone || `9${id.toString().slice(-9).padStart(9, '0')}`;

  const res = await request(app).post('/api/auth/register').send({
    name: `Test User ${id}`,
    email,
    phone: phoneNum,
    password
  });
  if (res.status !== 201) {
    throw new Error(`createUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  }

  let token = res.body.token;
  if (role === 'admin') {
    await User.update({ role: 'admin' }, { where: { id: res.body.id } });
    await TenantMembership.update({ role: 'admin' }, { where: { userId: res.body.id } });
    // role is embedded server-side via req.user lookup on every request, not in the
    // JWT itself, so no new token is needed — but re-login keeps this explicit/safe.
    // Admin login now requires a second factor (email OTP) — the real
    // sendEmail is mocked in tests (see vitest.setup.js), so pull the code
    // back out via getLastOtp instead of hardcoding one.
    const loginRes = await request(app).post('/api/auth/login').send({ email, password });
    if (loginRes.body.requiresTwoFactor) {
      const otp = getLastOtp(email);
      const verifyRes = await request(app).post('/api/auth/login/verify-2fa').send({ email, otp });
      token = verifyRes.body.token;
    } else {
      token = loginRes.body.token;
    }
  }

  return { id: res.body.id, email, phone: phoneNum, password, token, role };
};

export const authed = (token) => (req) => req.set('Authorization', `Bearer ${token}`);

// Real OTP emails are sent through the mocked ../utils/sendEmail.js (see
// vitest.setup.js), which records every call on globalThis.__sentEmails
// instead of hitting a real SMTP server. Tests exercising verify/reset flows
// pull the actual code out of there rather than relying on a hardcoded value.
export const getLastOtp = (email) => {
  const sent = (globalThis.__sentEmails || []).filter((e) => e.to === email).pop();
  if (!sent) throw new Error(`No OTP email captured for ${email}`);
  const match = sent.text.match(/\d{4}/);
  if (!match) throw new Error(`No 4-digit OTP found in email text: ${sent.text}`);
  return match[0];
};

export const seedCategory = async () => {
  const id = uniq();
  const category = await Category.create({ slug: `cat-${id}`, nameEn: `Category ${id}`, nameHi: `श्रेणी ${id}` });
  const subcategory = await Subcategory.create({
    slug: `subcat-${id}`, nameEn: `Subcategory ${id}`, nameHi: `उपश्रेणी ${id}`, categoryId: category.id
  });
  return { category, subcategory };
};

export const seedProduct = async (overrides = {}) => {
  const { category, subcategory } = overrides.category ? {} : await seedCategory();
  const id = uniq();
  const product = await Product.create({
    slug: `prod-${id}`,
    nameEn: `Product ${id}`,
    nameHi: `उत्पाद ${id}`,
    categoryId: overrides.categoryId || category.id,
    subcategoryId: overrides.subcategoryId || subcategory.id,
    price: overrides.price ?? 1000,
    inStock: overrides.inStock ?? true,
    ...overrides
  });
  return product;
};

export { app };

// A second (or Nth) workspace, for tests that prove one tenant cannot see another.
export const createTenant = async ({ name, status = 'active', plan = 'growth' } = {}) => {
  const id = uniq();
  const tenant = await Tenant.create({ slug: `t-${id}`, name: name || `Tenant ${id}`, status });
  // Same as onboarding: every tenant has a subscription. Test workspaces get a
  // roomy active plan so ordinary tests never trip plan limits (those tests set
  // up their own).
  await Subscription.create({ tenantId: tenant.id, planKey: plan, status: 'active' });
  return tenant;
};

// A user whose only membership is in `tenantId`, with a ready bearer token.
// Created directly through the models (the public register endpoint always
// joins the default workspace), mirroring what an invite or onboarding does.
export const createUserIn = async (tenantId, { role = 'customer', userRole } = {}) => {
  const id = uniq();
  const user = await User.create({
    name: `Tenant User ${id}`,
    email: `tu_${id}@example.com`,
    phone: `8${id.toString().slice(-9).padStart(9, '0')}`,
    password: 'not-used-in-these-tests',
    role: userRole || (['owner', 'admin'].includes(role) ? 'admin' : 'user'),
    isVerified: true,
  });
  await TenantMembership.create({ userId: user.id, tenantId, role });
  const session = await Session.create({ userId: user.id, userAgent: 'test', ip: '127.0.0.1' });
  const token = jwt.sign({ id: user.id, tokenVersion: 0, sessionId: session.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return { id: user.id, token, tenantId, role };
};
