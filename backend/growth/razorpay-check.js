import test from "node:test";
import assert from "node:assert/strict";
import { fixture, validateFixture } from "./razorpay-fixture.js";
const intent = {
  org: 3,
  plan: "Pro",
  amount: 1499,
  currency: "INR",
  revision: 2,
};
test("synthetic Razorpay charges use paise and distinguish failed payments", () => {
  for (const failed of [false, true]) {
    const sample = fixture(intent, failed);
    assert.equal(JSON.parse(sample.raw).payload.payment.entity.amount, 149900);
    assert.equal(
      validateFixture(sample, intent).outcome,
      failed ? "failed" : "paid",
    );
  }
});
test("reject altered bytes, wrong event id, stale or unrelated plans and charges", () => {
  const sample = fixture(intent, false);
  const verify = (msg, changes = {}) =>
    validateFixture(msg, { ...intent, ...changes });
  assert.throws(
    () =>
      verify({ ...sample, raw: Buffer.concat([sample.raw, Buffer.from(" ")]) }),
    /signature/,
  );
  assert.throws(
    () =>
      verify({
        ...sample,
        headers: { ...sample.headers, "x-razorpay-event-id": "wrong" },
      }),
    /mismatch/,
  );
  for (const changes of [
    { org: 2 },
    { plan: "Scale" },
    { amount: 10 },
    { revision: 1 },
    { currency: "USD" },
  ])
    assert.throws(() => verify(sample, changes), /mismatch/);
});
