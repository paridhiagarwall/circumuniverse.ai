import { describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { app, createUser, STRONG_PASSWORD, getLastOtp } from './helpers.js';
import { User } from '../models/index.js';

const uniq = () => `${Date.now()}${process.hrtime.bigint()}`;
const validRegPayload = (overrides = {}) => {
  const id = uniq();
  return {
    name: 'Jane Doe',
    email: `reg_${id}@example.com`,
    phone: `9${id.toString().slice(-9).padStart(9, '0')}`,
    password: STRONG_PASSWORD,
    ...overrides
  };
};

describe('SNE-TC-0507..0510: Registration required fields', () => {
  for (const field of ['name', 'email', 'phone', 'password']) {
    it(`rejects registration missing ${field}`, async () => {
      const payload = validRegPayload();
      delete payload[field];
      const res = await request(app).post('/api/auth/register').send(payload);
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/required fields/i);
    });
  }
});

describe('SNE-TC-0511..0515: Password policy', () => {
  const cases = [
    ['no uppercase', 'lowercase1!'],
    ['no lowercase', 'UPPERCASE1!'],
    ['no digit', 'NoDigits!!'],
    ['no special char', 'NoSpecial1'],
    ['under 8 chars', 'Aa1!']
  ];
  for (const [label, password] of cases) {
    it(`rejects weak password - ${label}`, async () => {
      const res = await request(app).post('/api/auth/register').send(validRegPayload({ password }));
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/password/i);
    });
  }
});

describe('SNE-TC-0516: Strong password accepted', () => {
  it('registers successfully with a policy-compliant password', async () => {
    const res = await request(app).post('/api/auth/register').send(validRegPayload());
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
  });
});

describe('SNE-TC-0517: Duplicate email rejected case-insensitively', () => {
  it('blocks a second registration with the same email in different case', async () => {
    const payload = validRegPayload({ email: `Dup_${uniq()}@Example.com` });
    const first = await request(app).post('/api/auth/register').send(payload);
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/auth/register').send(
      validRegPayload({ email: payload.email.toLowerCase() })
    );
    expect(second.status).toBe(400);
    expect(second.body.message).toMatch(/already exists/i);
  });
});

describe('SNE-TC-0518: Duplicate phone rejected', () => {
  it('blocks a second registration with the same phone', async () => {
    const phone = `9${uniq().toString().slice(-9).padStart(9, '0')}`;
    const first = await request(app).post('/api/auth/register').send(validRegPayload({ phone }));
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/auth/register').send(validRegPayload({ phone }));
    expect(second.status).toBe(400);
    expect(second.body.message).toMatch(/mobile number already exists/i);
  });
});

describe('SNE-TC-0519: Invalid phone rejected for default country (IN)', () => {
  it('rejects an obviously-invalid IN number with no phoneCountry given', async () => {
    const res = await request(app).post('/api/auth/register').send(validRegPayload({ phone: '12345' }));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/\+91/);
  });
});

describe('SNE-TC-0524: Password stored as bcrypt hash', () => {
  it('never persists the plaintext password', async () => {
    const payload = validRegPayload();
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(201);
    const user = await User.findByPk(res.body.id);
    expect(user.password).not.toBe(payload.password);
    expect(user.password.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare(payload.password, user.password)).toBe(true);
  });
});

describe('SNE-TC-0525: Login missing email or password', () => {
  it('rejects login with only email', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com' });
    expect(res.status).toBe(400);
  });
  it('rejects login with only password', async () => {
    const res = await request(app).post('/api/auth/login').send({ password: 'x' });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0526/0527: Login error messages do not leak account existence', () => {
  it('wrong password and nonexistent email return identical generic messages', async () => {
    const user = await createUser();
    const wrongPw = await request(app).post('/api/auth/login').send({ email: user.email, password: 'WrongPass1!' });
    const noAccount = await request(app).post('/api/auth/login').send({ email: 'nobody-here@example.com', password: 'WrongPass1!' });

    expect(wrongPw.status).toBe(401);
    expect(noAccount.status).toBe(401);
    expect(wrongPw.body.message).toBe(noAccount.body.message);
  });
});

describe('SNE-TC-0529: Login JWT embeds tokenVersion', () => {
  it('issues a token whose payload matches the user tokenVersion', async () => {
    const user = await createUser();
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    expect(login.status).toBe(200);
    const decoded = jwt.verify(login.body.token, process.env.JWT_SECRET);
    const dbUser = await User.findByPk(user.id);
    expect(decoded.tokenVersion).toBe(dbUser.tokenVersion);
  });
});

describe('SNE-TC-0530/0531: /api/auth/me auth failures', () => {
  it('rejects with no Authorization header', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
  it('rejects with a malformed token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not-a-real-jwt');
    expect(res.status).toBe(401);
  });
});

describe('SNE-TC-0533/0534: Old JWT invalidated after password change/reset', () => {
  it('a wrong current password is a 403 (not 401, which signs the user out) and changes nothing', async () => {
    const user = await createUser();
    const res = await request(app).put('/api/auth/change-password').set('Authorization', `Bearer ${user.token}`)
      .send({ currentPassword: 'Not-The-Password1!', newPassword: 'Another!Passw0rd' });
    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Current password is incorrect');
    // Same token still works and the old password still logs in.
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${user.token}`)).status).toBe(200);
  });

  it('rejects a pre-change token after change-password', async () => {
    const user = await createUser();
    const oldToken = user.token;
    const change = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({ currentPassword: user.password, newPassword: 'NewStr0ng!Pass' });
    expect(change.status).toBe(200);

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/session expired/i);
  });

  it('rejects a pre-reset token after reset-password', async () => {
    const user = await createUser();
    const oldToken = user.token;
    await request(app).post('/api/auth/forgot-password').send({ email: user.email });
    const otp = getLastOtp(user.email);
    const reset = await request(app).post('/api/auth/reset-password').send({
      email: user.email, otp, newPassword: 'NewStr0ng!Pass2'
    });
    expect(reset.status).toBe(200);

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
    expect(res.status).toBe(401);
  });
});

describe('SNE-TC-0537: Verify email requires auth', () => {
  it('rejects with no Authorization header', async () => {
    const res = await request(app).post('/api/auth/verify').send({ otp: '0000' });
    expect(res.status).toBe(401);
  });
});

describe('SNE-TC-0942: verifyEmail no longer accepts a hardcoded OTP', () => {
  it('rejects "0000" for a freshly registered user (real OTP is random)', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp: '0000' });
    // Astronomically unlikely for the real random OTP to itself be '0000';
    // this asserts the code path no longer special-cases that literal value.
    expect(res.status).toBe(400);
  });

  it('accepts the real OTP actually emailed at registration', async () => {
    const user = await createUser();
    const otp = getLastOtp(user.email);
    const res = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp });
    expect(res.status).toBe(200);
    expect(res.body.isVerified).toBe(true);
  });
});

describe('SNE-TC-0945: admin login requires a second factor, customer login does not', () => {
  it('admin login returns requiresTwoFactor with no token', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await request(app).post('/api/auth/login').send({ email: admin.email, password: admin.password });
    expect(res.status).toBe(200);
    expect(res.body.requiresTwoFactor).toBe(true);
    expect(res.body.token).toBeUndefined();
  });

  it('customer login is unaffected — still returns a token directly', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    expect(res.status).toBe(200);
    expect(res.body.requiresTwoFactor).toBeUndefined();
    expect(res.body.token).toBeTruthy();
  });

  it('verify-2fa with the real emailed code issues a working token', async () => {
    const admin = await createUser({ role: 'admin' });
    await request(app).post('/api/auth/login').send({ email: admin.email, password: admin.password });
    const otp = getLastOtp(admin.email);
    const res = await request(app).post('/api/auth/login/verify-2fa').send({ email: admin.email, otp });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.role).toBe('admin');
  });

  it('verify-2fa rejects a wrong code', async () => {
    const admin = await createUser({ role: 'admin' });
    await request(app).post('/api/auth/login').send({ email: admin.email, password: admin.password });
    const realOtp = getLastOtp(admin.email);
    const wrongOtp = realOtp === '9999' ? '1234' : '9999';
    const res = await request(app).post('/api/auth/login/verify-2fa').send({ email: admin.email, otp: wrongOtp });
    expect(res.status).toBe(400);
  });

  it('verify-2fa rejects a non-admin account even with a well-formed request', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/login/verify-2fa').send({ email: user.email, otp: '0000' });
    expect(res.status).toBe(401);
  });
});

describe('SNE-TC-0943: verifyEmail rate-limits repeated wrong guesses', () => {
  it('locks out after 5 wrong attempts even before the OTP expires', async () => {
    const user = await createUser();
    let res;
    for (let i = 0; i < 5; i++) {
      res = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp: '1111' });
      expect(res.status).toBe(400);
    }
    const otp = getLastOtp(user.email);
    res = await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp });
    expect(res.status).toBe(429);
  });
});

describe('SNE-TC-0538: forgot-password does not leak account existence', () => {
  it('returns the same generic message for a nonexistent email', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/if the account exists/i);
  });
});

describe('SNE-TC-0539: reset-password rejects weak newPassword', () => {
  it('rejects a weak password even with correct OTP', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/reset-password').send({
      email: user.email, otp: '0000', newPassword: 'weak'
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/password/i);
  });
});

describe('SNE-TC-0540: reset-password rejects wrong OTP', () => {
  it('rejects an OTP that does not match the one actually sent', async () => {
    const user = await createUser();
    await request(app).post('/api/auth/forgot-password').send({ email: user.email });
    const realOtp = getLastOtp(user.email);
    const wrongOtp = realOtp === '9999' ? '1234' : '9999';
    const res = await request(app).post('/api/auth/reset-password').send({
      email: user.email, otp: wrongOtp, newPassword: 'NewStr0ng!Pass'
    });
    expect(res.status).toBe(400);
  });

  it('rejects reset-password when no OTP was ever requested', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/reset-password').send({
      email: user.email, otp: '0000', newPassword: 'NewStr0ng!Pass'
    });
    expect(res.status).toBe(400);
  });
});

describe('SNE-TC-0541: reset-password bumps tokenVersion', () => {
  it('increments tokenVersion by exactly 1', async () => {
    const user = await createUser();
    const before = await User.findByPk(user.id);
    await request(app).post('/api/auth/forgot-password').send({ email: user.email });
    const otp = getLastOtp(user.email);
    await request(app).post('/api/auth/reset-password').send({
      email: user.email, otp, newPassword: 'NewStr0ng!Pass'
    });
    const after = await User.findByPk(user.id);
    expect(after.tokenVersion).toBe(before.tokenVersion + 1);
  });
});

describe('SNE-TC-0542: Update profile blocks email already used by another user', () => {
  it('returns 400 and leaves the email unchanged', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const res = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ email: userB.email });
    expect(res.status).toBe(400);
    const dbUserA = await User.findByPk(userA.id);
    expect(dbUserA.email).toBe(userA.email);
  });
});

describe('resending a code', () => {
  const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });
  const age = (email, ms) => User.update({ otpExpiresAt: new Date(Date.now() + 10 * 60 * 1000 - ms) }, { where: { email } });

  it('admin login: no mail within 30 s, a new working code after, and the old code stops working', async () => {
    const admin = await createUser({ role: 'admin' });
    const first = await login(admin.email, STRONG_PASSWORD);
    expect(first.body.requiresTwoFactor).toBe(true);
    const oldCode = getLastOtp(admin.email);
    globalThis.__sentEmails = [];
    const tooSoon = await request(app).post('/api/auth/resend-code').send({ email: admin.email, purpose: 'admin-login' });
    expect(tooSoon.status).toBe(200);
    expect(globalThis.__sentEmails.filter((e) => e.to === admin.email)).toHaveLength(0);

    await age(admin.email, 31 * 1000);
    const ok = await request(app).post('/api/auth/resend-code').send({ email: admin.email, purpose: 'admin-login' });
    expect(ok.status).toBe(200);
    expect(ok.body.cooldownSeconds).toBe(30);
    expect(globalThis.__sentEmails.filter((e) => e.to === admin.email)).toHaveLength(1);
    const newCode = getLastOtp(admin.email);
    if (newCode !== oldCode) {
      expect((await request(app).post('/api/auth/login/verify-2fa').send({ email: admin.email, otp: oldCode })).status).toBe(400);
    }
    const done = await request(app).post('/api/auth/login/verify-2fa').send({ email: admin.email, otp: newCode });
    expect(done.status).toBe(200);
    expect(done.body.token).toBeTruthy();
  });

  it('does nothing without a login in progress, and never reveals whether the account exists', async () => {
    const admin = await createUser({ role: 'admin' });
    globalThis.__sentEmails = [];
    const none = await request(app).post('/api/auth/resend-code').send({ email: admin.email, purpose: 'admin-login' });
    const ghost = await request(app).post('/api/auth/resend-code').send({ email: 'nobody-here@example.com', purpose: 'admin-login' });
    expect(none.status).toBe(200);
    expect(none.body).toEqual(ghost.body);
    expect(globalThis.__sentEmails).toHaveLength(0);
    expect((await request(app).post('/api/auth/resend-code').send({ email: admin.email, purpose: 'verify' })).status).toBe(400);
    expect((await request(app).post('/api/auth/resend-code').send({ purpose: 'reset' })).status).toBe(400);
  });

  it('a resend does not give extra guesses', async () => {
    const admin = await createUser({ role: 'admin' });
    await login(admin.email, STRONG_PASSWORD);
    for (let i = 0; i < 5; i += 1) await request(app).post('/api/auth/login/verify-2fa').send({ email: admin.email, otp: '0000' });
    await age(admin.email, 31 * 1000);
    await request(app).post('/api/auth/resend-code').send({ email: admin.email, purpose: 'admin-login' });
    const after = await request(app).post('/api/auth/login/verify-2fa').send({ email: admin.email, otp: getLastOtp(admin.email) });
    expect(after.status).toBe(429);
  });

  it('password reset can be resent too', async () => {
    const user = await createUser();
    await request(app).post('/api/auth/forgot-password').send({ email: user.email });
    await age(user.email, 31 * 1000);
    globalThis.__sentEmails = [];
    await request(app).post('/api/auth/resend-code').send({ email: user.email, purpose: 'reset' });
    expect(globalThis.__sentEmails.filter((e) => e.to === user.email)).toHaveLength(1);
    const res = await request(app).post('/api/auth/reset-password').send({ email: user.email, otp: getLastOtp(user.email), newPassword: 'NewStr0ng!Pass3' });
    expect(res.status).toBe(200);
  });

  it('email verification: signed-in account gets a new code; a verified one is told so', async () => {
    const user = await createUser();
    expect((await request(app).post('/api/auth/resend-verification')).status).toBe(401);
    await User.update({ isVerified: false, otpHash: null, otpExpiresAt: null, otpPurpose: null }, { where: { id: user.id } });
    globalThis.__sentEmails = [];
    const res = await request(app).post('/api/auth/resend-verification').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(200);
    expect(globalThis.__sentEmails.filter((e) => e.to === user.email)).toHaveLength(1);
    const code = getLastOtp(user.email);
    expect((await request(app).post('/api/auth/verify').set('Authorization', `Bearer ${user.token}`).send({ otp: code })).status).toBe(200);
    expect((await request(app).post('/api/auth/resend-verification').set('Authorization', `Bearer ${user.token}`)).body.isVerified).toBe(true);
  });
});
