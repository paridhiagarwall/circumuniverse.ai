// Standard strong-password policy: 8+ characters, at least one uppercase, one
// lowercase, one digit, and one special character. Mirrored server-side in
// backend/controllers/authController.js (isStrongPassword) — the backend
// enforces this independently and must never rely on this client-side check alone.
export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character.';

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export const isStrongPassword = (pw) => typeof pw === 'string' && STRONG_PASSWORD_REGEX.test(pw);
