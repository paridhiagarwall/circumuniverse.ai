import { createHmac } from "node:crypto";
import { readFileSync, lstatSync } from "node:fs";
import { join } from "node:path";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function encodeSecret(key) {
  let bits = 0,
    value = 0,
    result = "";
  for (const byte of key) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}
export function decodeSecret(text) {
  if (typeof text !== "string" || !/^[A-Z2-7]{16,128}$/i.test(text))
    throw Error("Invalid authenticator secret");
  let bits = 0,
    value = 0,
    bytes = [];
  for (const char of text.toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if (bits && value & ((1 << bits) - 1))
    throw Error("Invalid authenticator padding");
  const key = Buffer.from(bytes);
  if (encodeSecret(key) !== text.toUpperCase())
    throw Error("Invalid authenticator encoding");
  return key;
}
export function code(key, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", key).update(counter).digest();
  const value = mac.readUInt32BE(mac[19] & 15) & 0x7fffffff;
  return String(value % 1000000).padStart(6, "0");
}
export const currentStep = () => Math.floor(Date.now() / 30000);
// Synthetic demo helper only; operational verification reads the encrypted account record.
export function accountKey(email) {
  if (
    !["test", "development"].includes(process.env.NODE_ENV) ||
    !["admin@example.test", "ads@example.test"].includes(email?.toLowerCase())
  )
    throw Error("Seeded local accounts only");
  const path =
    process.env.GROWTH_DEMO_FACTORS ||
    join(process.env.GROWTH_MAILBOX || "", "../factors/accounts.json");
  const stat = lstatSync(path);
  if (
    !stat.isFile() ||
    stat.uid !== process.getuid() ||
    (stat.mode & 0o777) !== 0o600
  )
    throw Error("Private demo factor file required");
  const secret = JSON.parse(readFileSync(path, "utf8"))[email.toLowerCase()];
  return decodeSecret(secret);
}
export const otp = (email) => code(accountKey(email), currentStep());
