import request from 'supertest';
import app from '../app.js';
import { User, Category, Subcategory, Product } from '../models/index.js';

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
