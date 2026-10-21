import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import fs from 'node:fs';
import path from 'node:path';
import { Op } from 'sequelize';
import { User, Session, Tenant, TenantMembership, sequelize } from '../models/index.js';
import { assertWithinPlan, sendPlanLimit } from '../utils/entitlements.js';
import { DEFAULT_TENANT_ID } from '../models/tenantColumn.js';
import { resolveMembership } from '../middleware/tenantContext.js';
import { isStaffRole, legacyRole } from '../utils/permissions.js';
import { isPlatformAdmin } from '../utils/platform.js';

// The role a user holds in the workspace they would act in (their oldest active
// membership), or 'customer' when they have none. Authorization never reads
// User.role any more; this is what login and /auth/me report.
const workspaceRoleOf = async (userId) => {
  const resolved = await resolveMembership(userId);
  return resolved.error ? 'customer' : resolved.membership.role;
};
import { isValidMobileForCountry, mobileValidationMessage, normalizeNationalNumber } from '../utils/phoneValidation.js';
import { generateOtp, hashOtp, compareOtp, isOtpUsable, clearOtp, OTP_TTL_MS, MAX_OTP_ATTEMPTS } from '../utils/otp.js';
import { sendEmail } from '../utils/sendEmail.js';
import * as Sentry from '@sentry/node';

// Any two-letter code not recognized by libphonenumber-js falls back to 'IN' — matches
// every pre-existing account (all 10-digit Indian numbers) and covers any caller that
// hits this API directly without a phoneCountry (e.g. an older client).
const DEFAULT_PHONE_COUNTRY = 'IN';

// Standard strong-password policy: 8+ characters, at least one uppercase, one
// lowercase, one digit, and one special character. Mirrored client-side in
// Auth.jsx/AccountSettings.jsx (src/lib/passwordRules.js) — enforced here
// independently so the API never trusts client-side validation alone.
export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character.';
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const isStrongPassword = (pw) => typeof pw === 'string' && STRONG_PASSWORD_REGEX.test(pw);

// Generate JWT. tokenVersion is embedded so existing tokens can be invalidated
// server-side (see protect()) without needing a token blacklist. sessionId
// backs the per-device session list/revoke feature — a token issued before
// that shipped has no sessionId, and protect() treats that as backward
// compatible rather than force-logging out every existing session at once.
const generateToken = (id, tokenVersion, sessionId) => {
  return jwt.sign({ id, tokenVersion, sessionId }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// One row per issued token — see Session.js and authMiddleware.js's protect().
const createSession = (userId, req) =>
  Session.create({
    userId,
    userAgent: req.headers['user-agent'] || null,
    ip: req.ip,
  });

// tokenVersion already invalidates every existing JWT for this user at the
// protect() check — this just keeps the Session table's revokedAt in sync so
// the session list doesn't keep showing those tokens as still active.
const revokeAllSessions = (userId) =>
  Session.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null } });

// Sends the OTP email; if that fails (e.g. SMTP_USER/SMTP_PASS not set
// locally), falls back to logging it to the server console outside
// production so local dev/testing isn't blocked on having real SMTP
// credentials configured. Never falls back in production — a delivery
// failure there must be visible as an error, not silently work anyway.
// Also written to a local-only file (never committed — see .gitignore) so
// Playwright's real-browser E2E suite can read a code it has no other way to
// obtain (the hash in the DB isn't reversible, and there's no email inbox to
// check). One line per OTP; readers take the last line for a given email.
const DEV_OTP_LOG_PATH = path.join(process.cwd(), 'dev-otp.log');

// Not awaited: SMTP from the host can take 10 to 20 seconds, and nothing in the
// response depends on it (the code is already stored and the user can ask for a
// new one). Waiting made signup, admin login and password reset feel frozen.
// A failure is still logged, and in production it is never silently covered.
const notifyOtp = ({ to, subject, otp }) => {
  sendEmail({ to, subject, text: `Your code is ${otp}. It expires in 10 minutes.` }).catch((emailErr) => {
    console.error(`Failed to send OTP email to ${to}:`, emailErr.message);
    // The API response already went out as a success (register/login don't
    // wait on this) — this report is the only way a delivery failure in
    // production becomes visible at all, short of reading server logs.
    Sentry.captureException(emailErr, { tags: { flow: 'otp-email' }, extra: { to, subject } });
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[DEV] OTP for ${to}: ${otp}`);
      fs.appendFile(DEV_OTP_LOG_PATH, `${to}\t${otp}\n`, () => {});
    }
  });
};

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
export const registerUser = async (req, res) => {
  try {
    const { name, email, phone, phoneCountry, password, companyName, gstNumber } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({ message: 'Please add all required fields' });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({ message: PASSWORD_POLICY_MESSAGE });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanPhoneCountry = (phoneCountry || DEFAULT_PHONE_COUNTRY).trim().toUpperCase();
    const cleanPhone = normalizeNationalNumber(phone.trim(), cleanPhoneCountry);

    if (!isValidMobileForCountry(cleanPhone, cleanPhoneCountry)) {
      return res.status(400).json({ message: mobileValidationMessage(cleanPhoneCountry) });
    }

    // Check email uniqueness (case-insensitive: emails are stored lowercase, but this
    // guards against any legacy/non-normalized rows too)
    const emailExists = await User.findOne({ where: { email: { [Op.iLike]: cleanEmail } } });
    if (emailExists) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    // Check phone uniqueness
    const phoneExists = await User.findOne({ where: { phone: cleanPhone } });
    if (phoneExists) {
      return res.status(400).json({ message: 'An account with this mobile number already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Who is signing up. A customer joins a workspace's storefront (the default
    // workspace unless a workspace slug is given); a business account joins no
    // workspace here and creates its own right after verifying (POST /api/workspaces).
    const isBusiness = req.body.accountType === 'business';
    let joinTenantId = DEFAULT_TENANT_ID;
    if (!isBusiness && req.body.tenantSlug) {
      const target = await Tenant.findOne({ where: { slug: String(req.body.tenantSlug) } });
      if (!target || !['trial', 'active'].includes(target.status)) {
        return res.status(404).json({ message: 'Workspace not found' });
      }
      joinTenantId = target.id;
    }
    if (!isBusiness) {
      try { await assertWithinPlan(joinTenantId, 'customer'); } catch (limitError) {
        if (sendPlanLimit(res, limitError)) return;
        throw limitError;
      }
    }

    const otp = generateOtp();
    // The user and the membership are created together so a customer account
    // can never exist without a workspace.
    const user = await sequelize.transaction(async (transaction) => {
      const created = await User.create({
      name: name.trim(),
      phone: cleanPhone,
      phoneCountry: cleanPhoneCountry,
      email: cleanEmail,
      password: hashedPassword,
      companyName,
      gstNumber,
      isVerified: false,
      otpHash: await hashOtp(otp),
      otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
      otpPurpose: 'verify',
      otpAttempts: 0,
    }, { transaction });
      if (!isBusiness) {
        await TenantMembership.create({ userId: created.id, tenantId: joinTenantId, role: 'customer' }, { transaction });
      }
      return created;
    });

    if (user) {
      notifyOtp({ to: user.email, subject: 'Verify your CircumUniverse account', otp });
      const session = await createSession(user.id, req);
      res.status(201).json({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        phoneCountry: user.phoneCountry,
        role: legacyRole(await workspaceRoleOf(user.id)),
        isVerified: user.isVerified,
        token: generateToken(user.id, user.tokenVersion, session.id),
      });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    console.error('Register Error:', error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'An account with these details already exists.' });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Verify email OTP
// @route   POST /api/auth/verify
// @access  Private
export const verifyEmail = async (req, res) => {
  try {
    const { otp } = req.body;
    if (!otp) {
      return res.status(400).json({ message: 'Verification code is required.' });
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.isVerified) {
      return res.json({ message: 'Email already verified.', isVerified: true });
    }

    if (!isOtpUsable(user, 'verify')) {
      return res.status(400).json({ message: 'Verification code expired or not requested. Please register again or request a new code.' });
    }

    if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many attempts. Please request a new code.' });
    }

    const isMatch = await compareOtp(otp, user.otpHash);
    if (!isMatch) {
      user.otpAttempts += 1;
      await user.save();
      return res.status(400).json({ message: 'Invalid verification code.' });
    }

    user.isVerified = true;
    clearOtp(user);
    await user.save();
    res.json({ message: 'Email verified successfully.', isVerified: true });
  } catch (error) {
    console.error('Verify Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
}

// @desc    Authenticate a user
// @route   POST /api/auth/login
// @access  Public
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide email and password' });
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({ where: { email: { [Op.iLike]: cleanEmail } } });

    if (user && (await bcrypt.compare(password, user.password))) {
      // Admins hold refund/quotation/pricing authority — require a second
      // factor beyond password before issuing a token. Customers keep
      // single-factor login; this only gates the higher-privilege role.
      if (isStaffRole(await workspaceRoleOf(user.id)) || isPlatformAdmin(user)) {
        const otp = generateOtp();
        user.otpHash = await hashOtp(otp);
        user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
        user.otpPurpose = 'admin-login';
        user.otpAttempts = 0;
        await user.save();
        notifyOtp({ to: user.email, subject: 'Your CircumUniverse admin login code', otp });
        return res.json({ requiresTwoFactor: true, email: user.email });
      }

      const session = await createSession(user.id, req);
      res.json({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        phoneCountry: user.phoneCountry,
        role: legacyRole(await workspaceRoleOf(user.id)),
        isVerified: user.isVerified,
        token: generateToken(user.id, user.tokenVersion, session.id),
      });
    } else {
      // Security: Don't leak if email exists
      res.status(401).json({ message: 'Email or password is incorrect.' });
    }
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Complete admin login by verifying the second-factor OTP
// @route   POST /api/auth/login/verify-2fa
// @access  Public
export const verifyLoginOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and verification code are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ where: { email: { [Op.iLike]: cleanEmail } } });
    if (!user || !(isStaffRole(await workspaceRoleOf(user.id)) || isPlatformAdmin(user))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }

    if (!isOtpUsable(user, 'admin-login')) {
      return res.status(400).json({ message: 'Verification code expired or not requested. Please log in again.' });
    }

    if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many attempts. Please log in again.' });
    }

    const isMatch = await compareOtp(otp, user.otpHash);
    if (!isMatch) {
      user.otpAttempts += 1;
      await user.save();
      return res.status(400).json({ message: 'Invalid verification code.' });
    }

    clearOtp(user);
    await user.save();

    const session = await createSession(user.id, req);
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      phoneCountry: user.phoneCountry,
      role: legacyRole(await workspaceRoleOf(user.id)),
      isVerified: user.isVerified,
      token: generateToken(user.id, user.tokenVersion, session.id),
    });
  } catch (error) {
    console.error('Verify Login OTP Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Forgot Password
// @route   POST /api/auth/forgot-password
// @access  Public
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({ where: { email: { [Op.iLike]: cleanEmail } } });
    if (user) {
      const otp = generateOtp();
      user.otpHash = await hashOtp(otp);
      user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      user.otpPurpose = 'reset';
      user.otpAttempts = 0;
      await user.save();
      notifyOtp({ to: user.email, subject: 'Your CircumUniverse password reset code', otp });
    }

    // Same message regardless of whether the account exists, so as not to leak emails.
    res.status(200).json({ message: 'If the account exists, an OTP has been sent.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password
// @access  Public
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    const cleanEmail = email.trim().toLowerCase();

    if (!otp) {
      return res.status(400).json({ message: 'Verification code is required.' });
    }

    // Previously unvalidated — resetPassword accepted any newPassword at all,
    // including a single character, bypassing the policy enforced everywhere else.
    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({ message: PASSWORD_POLICY_MESSAGE });
    }

    const user = await User.findOne({ where: { email: { [Op.iLike]: cleanEmail } } });
    if (!user) {
      return res.status(404).json({ message: "We couldn't verify this account. Please try again." });
    }

    if (!isOtpUsable(user, 'reset')) {
      return res.status(400).json({ message: 'Verification code expired or not requested. Please request a new one.' });
    }

    if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many attempts. Please request a new code.' });
    }

    const isMatch = await compareOtp(otp, user.otpHash);
    if (!isMatch) {
      user.otpAttempts += 1;
      await user.save();
      return res.status(400).json({ message: 'Invalid verification code.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    user.password = hashedPassword;
    // Invalidate any JWTs issued before this reset — see protect() in authMiddleware.js
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    clearOtp(user);
    await user.save();
    await revokeAllSessions(user.id);

    res.status(200).json({ message: 'Password updated successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
}

// @desc    Get user data
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res) => {
  try {
    // Whitelist explicitly rather than dumping req.user — it may carry internal fields
    // (e.g. tokenVersion) that authMiddleware needs but clients shouldn't see.
    const { id, name, phone, phoneCountry, email, companyName, businessType, gstNumber, address, notificationPrefs, isVerified } = req.user;
    const role = legacyRole(req.membership?.role);
    const memberships = await TenantMembership.findAll({
      where: { userId: id, status: 'active' },
      include: [{ model: Tenant, as: 'tenant', attributes: ['id', 'name'] }]
    });
    const workspaces = memberships
      .filter((m) => m.tenant)
      .map((m) => ({ id: m.tenant.id, name: m.tenant.name, role: m.role }));
    res.status(200).json({
      id, name, phone, phoneCountry, email, role, companyName, businessType, gstNumber, address, notificationPrefs, isVerified,
      // null until the account has created or joined a workspace
      workspace: req.tenant ? { id: req.tenant.id, slug: req.tenant.slug, name: req.tenant.name, status: req.tenant.status, role: req.membership.role } : null,
      workspaces,
      platformAdmin: isPlatformAdmin(req.user)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = async (req, res) => {
  try {
    const { name, companyName, businessType, gstNumber, email, address, notificationPrefs } = req.body;

    const user = await User.findByPk(req.user.id);

    if (user) {
      if (name) user.name = name.trim();
      if (companyName !== undefined) user.companyName = companyName;
      if (businessType !== undefined) user.businessType = String(businessType).trim().slice(0, 60);
      if (gstNumber !== undefined) user.gstNumber = gstNumber;
      // Merge rather than replace: a client that sends only some address keys
      // must not silently drop the rest. Sending '' still clears a field.
      if (address !== undefined) {
        if (address === null || typeof address !== 'object' || Array.isArray(address)) {
          return res.status(400).json({ message: 'Address must be an object.' });
        }
        user.address = { ...(user.address || {}), ...address };
      }
      if (notificationPrefs !== undefined) user.notificationPrefs = notificationPrefs;
      if (email !== undefined) {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail) {
          return res.status(400).json({ message: 'Email is required.' });
        }
        // Check if another user has this email
        const emailExists = await User.findOne({ where: { email: { [Op.iLike]: cleanEmail } } });
        if (emailExists && emailExists.id !== user.id) {
          return res.status(400).json({ message: 'An account with this email already exists.' });
        }
        user.email = cleanEmail;
      }
      
      await user.save();

      res.json({
        id: user.id,
        name: user.name,
        phone: user.phone,
        phoneCountry: user.phoneCountry,
        email: user.email,
        companyName: user.companyName,
        businessType: user.businessType,
        gstNumber: user.gstNumber,
        address: user.address,
        notificationPrefs: user.notificationPrefs,
        role: legacyRole(await workspaceRoleOf(user.id)),
        isVerified: user.isVerified
      });
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    console.error('Update Profile Error:', error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'An account with these details already exists.' });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Change password (authenticated)
// @route   PUT /api/auth/change-password
// @access  Private
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Please provide current and new password' });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({ message: PASSWORD_POLICY_MESSAGE });
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      // Not 401: the frontend's fetch wrapper treats any 401 as an expired
      // session and signs the user out, so a typo here used to log them out.
      return res.status(403).json({ message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    // Invalidate any JWTs issued before this change — see protect() in authMiddleware.js
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await revokeAllSessions(user.id);

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    List this user's active sessions/devices
// @route   GET /api/auth/sessions
// @access  Private
export const listSessions = async (req, res) => {
  try {
    const sessions = await Session.findAll({
      where: { userId: req.user.id, revokedAt: null },
      order: [['lastActiveAt', 'DESC']],
    });
    res.json(sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      isCurrent: s.id === req.sessionId,
    })));
  } catch (error) {
    console.error('List Sessions Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Revoke one session/device (logs that device out, others unaffected)
// @route   DELETE /api/auth/sessions/:id
// @access  Private
export const revokeSession = async (req, res) => {
  try {
    const session = await Session.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!session) {
      return res.status(404).json({ message: 'Session not found.' });
    }
    session.revokedAt = new Date();
    await session.save();
    res.json({ message: 'Session revoked.' });
  } catch (error) {
    console.error('Revoke Session Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Log out the current device only (other sessions stay active)
// @route   POST /api/auth/logout
// @access  Private
export const logoutUser = async (req, res) => {
  try {
    if (req.sessionId) {
      await Session.update(
        { revokedAt: new Date() },
        { where: { id: req.sessionId, userId: req.user.id } }
      );
    }
    res.json({ message: 'Logged out.' });
  } catch (error) {
    console.error('Logout Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// A new code may be asked for this long after the last one was issued. The issue
// time is worked out from the expiry, so no extra column is needed.
export const RESEND_COOLDOWN_MS = 30 * 1000;
const RESEND_SUBJECTS = {
  'admin-login': 'Your CircumUniverse admin login code',
  reset: 'Your CircumUniverse password reset code',
  verify: 'Verify your CircumUniverse account',
};

// Issues a fresh code for a flow that is already under way. Never resets the
// wrong-attempt counter (otherwise "resend" would give unlimited guesses), and
// only acts when a still-valid code for that same flow exists, so it cannot be
// used to start a flow or to send mail to someone who never began one.
const reissueCode = async (user, purpose) => {
  if (!isOtpUsable(user, purpose)) return false;
  const issuedAt = new Date(user.otpExpiresAt).getTime() - OTP_TTL_MS;
  if (Date.now() - issuedAt < RESEND_COOLDOWN_MS) return false;
  const otp = generateOtp();
  user.otpHash = await hashOtp(otp);
  user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  await user.save();
  notifyOtp({ to: user.email, subject: RESEND_SUBJECTS[purpose], otp });
  return true;
};

// @desc    Send the code again for an admin login or a password reset
// @route   POST /api/auth/resend-code   body: { email, purpose: 'admin-login' | 'reset' }
// @access  Public. The answer is the same whether or not anything was sent.
export const resendCode = async (req, res) => {
  try {
    const { email, purpose } = req.body || {};
    if (typeof email !== 'string' || !['admin-login', 'reset'].includes(purpose)) {
      return res.status(400).json({ message: 'email and purpose are required.' });
    }
    const user = await User.findOne({ where: { email: { [Op.iLike]: email.trim().toLowerCase() } } });
    if (user) await reissueCode(user, purpose);
    res.json({ message: 'If a code was due, it has been sent again.', cooldownSeconds: RESEND_COOLDOWN_MS / 1000 });
  } catch (error) {
    console.error('Resend code error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Send the email-verification code again to the signed-in account
// @route   POST /api/auth/resend-verification
// @access  Private (account)
export const resendVerification = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.isVerified) return res.json({ message: 'Email already verified.', isVerified: true });
    // A signed-in, unverified account may always start a fresh code once the old one lapsed.
    if (!isOtpUsable(user, 'verify')) {
      const otp = generateOtp();
      user.otpHash = await hashOtp(otp);
      user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      user.otpPurpose = 'verify';
      user.otpAttempts = 0;
      await user.save();
      notifyOtp({ to: user.email, subject: RESEND_SUBJECTS.verify, otp });
    } else {
      await reissueCode(user, 'verify');
    }
    res.json({ message: 'If a code was due, it has been sent again.', cooldownSeconds: RESEND_COOLDOWN_MS / 1000 });
  } catch (error) {
    console.error('Resend verification error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
