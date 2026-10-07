import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { vi } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env.test') });
// A fixed, test-only key (32 zero-ish bytes) so tests that store encrypted secrets
// behave the same locally and in CI. Never used outside the test run.
process.env.APP_ENCRYPTION_KEY ||= Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');

// Never hit a real SMTP server in tests. Every send is recorded here instead
// so tests needing the actual OTP (see helpers.js getLastOtp) can read it
// back, the same way a real inbox would let a human read it.
globalThis.__sentEmails = [];
vi.mock('./utils/sendEmail.js', () => ({
  sendEmail: vi.fn(async ({ to, subject, text }) => {
    globalThis.__sentEmails.push({ to, subject, text });
  }),
}));
