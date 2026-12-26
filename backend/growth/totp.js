import { createHmac } from "node:crypto";
export function accountKey(email) {
  const secret = process.env.GROWTH_MFA_SECRET;
  if (!/^(?:[a-fA-F0-9]{2}){32,}$/.test(secret ?? ""))
    throw Error(
      "Configure a random GROWTH_MFA_SECRET of at least 32 bytes in hex",
    );
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("growth:totp:" + email.trim().toLowerCase())
    .digest();
}

export function code(key, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", key).update(counter).digest();
  const value = mac.readUInt32BE(mac[19] & 15) & 0x7fffffff;
  return String(value % 1000000).padStart(6, "0");
}

export const currentStep = () => Math.floor(Date.now() / 30000);
export const otp = (email) => code(accountKey(email), currentStep());
