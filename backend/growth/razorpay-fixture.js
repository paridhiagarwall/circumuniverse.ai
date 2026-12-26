// Offline contract exercise only. No provider URLs, live keys or public webhook.
import {
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
const secret = randomBytes(32);
const mac = (raw) => createHmac("sha256", secret).update(raw).digest();

export function fixture(intent, failed) {
  const id = randomUUID();
  const raw = Buffer.from(
    JSON.stringify({
      entity: "event",
      event: failed ? "payment.failed" : "subscription.charged",
      account_id: "acc_synthetic",
      contains: ["subscription", "payment"],
      payload: {
        subscription: {
          entity: {
            id: "sub_fixture_" + intent.org,
            plan_id: "plan_fixture_" + intent.plan,
            notes: { revision: String(intent.revision) },
          },
        },
        payment: {
          entity: {
            id: "pay_" + id,
            amount: intent.amount * 100,
            currency: intent.currency,
            status: failed ? "failed" : "captured",
          },
        },
      },
    }),
  );
  return {
    raw,
    headers: {
      "x-razorpay-signature": mac(raw).toString("hex"),
      "x-razorpay-event-id": "evt_" + id,
    },
  };
}

export function validateFixture({ raw, headers }, intent) {
  const signature = headers["x-razorpay-signature"];
  if (
    !Buffer.isBuffer(raw) ||
    !signature ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(mac(raw), Buffer.from(signature, "hex"))
  )
    throw Error("Invalid fixture signature");
  const event = JSON.parse(raw);
  const sub = event.payload.subscription.entity,
    payment = event.payload.payment.entity;
  const failed = event.event === "payment.failed";
  const provider = payment.id.slice(4);
  if (
    event.account_id !== "acc_synthetic" ||
    event.entity !== "event" ||
    (!failed && event.event !== "subscription.charged") ||
    sub.id !== "sub_fixture_" + intent.org ||
    sub.plan_id !== "plan_fixture_" + intent.plan ||
    sub.notes.revision !== String(intent.revision) ||
    payment.amount !== intent.amount * 100 ||
    payment.currency !== "INR" ||
    intent.currency !== "INR" ||
    payment.status !== (failed ? "failed" : "captured") ||
    headers["x-razorpay-event-id"] !== "evt_" + provider
  )
    throw Error("Fixture mismatch");
  return {
    provider,
    outcome: failed ? "failed" : "paid",
    source: "razorpay-fixture",
  };
}
