import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { encodeSecret, decodeSecret, code, otp, accountKey } from "./totp.js";

test("RFC 6238 SHA-1 vectors and strict base32 roundtrip", () => {
  const key = Buffer.from("12345678901234567890");
  for (const [time, expected] of [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
  ])
    assert.equal(code(key, Math.floor(time / 30)), expected);
  for (const length of [10, 20, 32, 40]) {
    const key = randomBytes(length);
    assert.deepEqual(decodeSecret(encodeSecret(key)), key);
  }
  for (const invalid of [
    "",
    null,
    "HELLO WORLD",
    "AAAAAAAAAAAAAAA!",
    "A".repeat(17),
  ])
    assert.throws(() => decodeSecret(invalid));
});
test("private fixtures use independent secrets, never shared-key derivation", async () => {
  process.env.NODE_ENV = "test";
  process.env.GROWTH_MAILBOX = await mkdtemp(join(tmpdir(), "growth-factors-"));
  const file = join(process.env.GROWTH_MAILBOX, ".demo-factors.json");
  process.env.GROWTH_DEMO_FACTORS = file;
  const records = Object.fromEntries(
    ["admin@example.test", "ads@example.test"].map((email) => [
      email,
      encodeSecret(randomBytes(32)),
    ]),
  );
  await writeFile(file, JSON.stringify(records), { mode: 0o600 });
  assert.notDeepEqual(
    accountKey("admin@example.test"),
    accountKey("ads@example.test"),
  );
  assert.match(otp("ADMIN@example.test"), /^[0-9]{6}$/);
  assert.throws(() => otp("outsider@example.test"), /local accounts/);
  process.env.NODE_ENV = "production";
  assert.throws(() => otp("admin@example.test"), /local accounts/);
});
