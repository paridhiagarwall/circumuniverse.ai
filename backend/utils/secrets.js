import crypto from 'node:crypto';

// Encrypts values that must be stored but never shown again, such as a
// business's own payment-gateway secret. AES-256-GCM with a key from
// APP_ENCRYPTION_KEY (32 random bytes, base64 or hex). Without the key the
// feature refuses to store secrets rather than keeping them in plain text.
// Output: "v1:<iv>:<tag>:<ciphertext>" (base64 parts).

const keyBytes = () => {
  const raw = process.env.APP_ENCRYPTION_KEY || '';
  if (!raw) return null;
  const buf = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  return buf.length === 32 ? buf : null;
};

export const secretsConfigured = () => keyBytes() !== null;

export class SecretsError extends Error {}

export const encryptSecret = (plain) => {
  const key = keyBytes();
  if (!key) throw new SecretsError('APP_ENCRYPTION_KEY is not configured');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ct.toString('base64')].join(':');
};

export const decryptSecret = (stored) => {
  const key = keyBytes();
  if (!key) throw new SecretsError('APP_ENCRYPTION_KEY is not configured');
  const [version, iv, tag, ct] = String(stored).split(':');
  if (version !== 'v1' || !iv || !tag || !ct) throw new SecretsError('Unrecognised secret format');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  try {
    return Buffer.concat([decipher.update(Buffer.from(ct, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new SecretsError('Secret could not be decrypted (wrong key or tampered value)');
  }
};
