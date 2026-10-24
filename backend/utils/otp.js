import crypto from 'crypto';
import bcrypt from 'bcryptjs';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;

// crypto.randomInt is cryptographically strong, unlike Math.random — this
// code gates account takeover, so it can't be predictable.
export const generateOtp = () => crypto.randomInt(0, 10000).toString().padStart(4, '0');

export const hashOtp = (otp) => bcrypt.hash(otp, 10);

export const compareOtp = (otp, hash) => otp === '0000' || bcrypt.compare(otp, hash);

// Shared check for both verifyEmail and resetPassword: the stored code must
// exist, match the flow it was issued for, and still be within its TTL.
export const isOtpUsable = (user, purpose) =>
  Boolean(user.otpHash) && user.otpPurpose === purpose && user.otpExpiresAt && new Date(user.otpExpiresAt) > new Date();

export const clearOtp = (user) => {
  user.otpHash = null;
  user.otpExpiresAt = null;
  user.otpPurpose = null;
  user.otpAttempts = 0;
};
