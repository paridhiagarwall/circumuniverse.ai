import { Check, X } from 'lucide-react';
import { useLang } from '../../lib/i18n';

// Mirrors PASSWORD_POLICY_MESSAGE / STRONG_PASSWORD_REGEX in
// src/lib/passwordRules.js (and backend/controllers/authController.js's
// isStrongPassword, the real enforcement) — this is feedback only, never the
// validation itself.
const RULES = [
  { label: 'At least 8 characters', test: (pw) => pw.length >= 8 },
  { label: 'An uppercase letter', test: (pw) => /[A-Z]/.test(pw) },
  { label: 'A lowercase letter', test: (pw) => /[a-z]/.test(pw) },
  { label: 'A number', test: (pw) => /\d/.test(pw) },
  { label: 'A special character', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

// Was a static "8+ characters, with uppercase..." caption that never told the
// customer which rule their password was still missing, or a bare alert() on
// submit (Account Settings' change-password form had no hint at all). Shows
// live per-rule pass/fail as they type, so registration/reset stop being a
// guess-and-check loop against the server's rejection message.
export default function PasswordStrengthMeter({ password }) {
  const { t } = useLang();
  const metCount = RULES.filter((r) => r.test(password)).length;
  const empty = password.length === 0;

  return (
    <div className="mt-1.5" aria-live="polite">
      {!empty && (
        <div className="flex gap-1 mb-1.5" aria-hidden="true">
          {RULES.map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${
                i >= metCount ? 'bg-gray-200' : metCount === RULES.length ? 'bg-green-500' : metCount >= 3 ? 'bg-amber-500' : 'bg-red-400'
              }`}
            />
          ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {RULES.map(({ label, test }) => {
          const met = !empty && test(password);
          return (
            <li key={label} className={`flex items-center gap-1 text-xs ${met ? 'text-green-600' : 'text-gray-400'}`}>
              {met ? <Check className="h-3 w-3 shrink-0" /> : <X className="h-3 w-3 shrink-0" />}
              {t(label)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
