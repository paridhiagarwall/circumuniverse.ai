import { describe, it, expect, vi, afterEach } from 'vitest';
import { validateEnv, assertEnv } from '../config/validateEnv.js';

const prodEnv = {
  NODE_ENV: 'production',
  JWT_SECRET: 's',
  DATABASE_URL: 'postgres://x',
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'k',
  RAZORPAY_KEY_ID: 'rzp_test_x',
  RAZORPAY_KEY_SECRET: 'sec',
  SMTP_USER: 'u',
  SMTP_PASS: 'p',
  SMTP_FROM: 'f',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SNE-TC-0961: env-var validation at boot', () => {
  it('requires only JWT_SECRET outside production', () => {
    expect(validateEnv({ NODE_ENV: 'development' }).missing).toEqual(['JWT_SECRET']);
    expect(validateEnv({ NODE_ENV: 'development', JWT_SECRET: 's' }).missing).toEqual([]);
  });

  it('passes a fully configured production env with no warnings', () => {
    expect(validateEnv(prodEnv)).toEqual({ missing: [], warnings: [] });
  });

  it('lists every missing production var, treating blank values as missing', () => {
    const { missing } = validateEnv({ NODE_ENV: 'production', JWT_SECRET: '   ' });
    expect(missing).toEqual([
      'JWT_SECRET', 'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
      'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET',
    ]);
  });

  it('only warns (does not fail) when SMTP vars are missing in production', () => {
    const { SMTP_USER, SMTP_PASS, SMTP_FROM, ...noSmtp } = prodEnv;
    expect(validateEnv(noSmtp)).toEqual({ missing: [], warnings: ['SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'] });
  });

  it('assertEnv exits non-zero and names the missing vars', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    assertEnv({ NODE_ENV: 'production' });
    expect(exit).toHaveBeenCalledWith(1);
    expect(err.mock.calls[0][0]).toMatch(/JWT_SECRET.*DATABASE_URL/);
  });

  it('assertEnv does not exit when config is valid', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {});
    assertEnv(prodEnv);
    expect(exit).not.toHaveBeenCalled();
  });
});
