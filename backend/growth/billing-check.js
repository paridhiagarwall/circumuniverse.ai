// Offline unit fixture. Never imports db.js or opens a socket.
import assert from "node:assert/strict";
import { billing, reconcile, reconcileBilling } from "./billing.js";

const plans = { Free: [0], Pro: [1499], Scale: [3999] };
const owner = { org: 17, role: "owner", kind: "supplier", status: "verified" };
let state = { revision: 0, plan: "Free", months: 0, payments: [], events: [] };

function check(ok, status = 400) {
  if (!ok) throw Object.assign(Error("denied"), { status });
}

async function request(body, actor = owner, failAudit = false) {
  const tx = structuredClone(state);
  async function one(sql, ...args) {
    if (sql.startsWith("select p.")) {
      const [org, revision] = args;
      return tx.payments.findLast(
        (p) =>
          p.org === org &&
          (revision === undefined
            ? p.outcome !== "failed"
            : revision === p.revision),
      );
    }
    if (sql.startsWith("insert into payments")) {
      const [org, plan, amount, revision, outcome] = args;
      const id = tx.payments.length + 1;
      tx.payments.push({ id, org, plan, amount, revision, outcome });
      return { id };
    }
    if (sql.startsWith("insert into sandbox_receipts")) {
      const [
        org,
        revision,
        payment,
        provider_id,
        refunded_payment,
        payload,
        signature,
        public_key,
      ] = args;
      const p = tx.payments.at(-1);
      assert.deepEqual([org, revision, payment], [p.org, p.revision, p.id]);
      Object.assign(p, {
        payment,
        provider_id,
        refunded_payment,
        payload,
        signature,
        public_key,
      });
      return;
    }
    assert.match(sql, /^select apply_fixture_entitlement/);
    const [revision, failed, next, renewal] = args;
    const org = actor.org;
    assert.equal(org, owner.org);
    assert.equal(revision, tx.revision++);
    if (!failed) {
      tx.plan = next;
      tx.months = next === "Free" ? 0 : renewal ? tx.months + 1 : 1;
    }
    return { id: org };
  }
  const response = await billing({
    action: "billing",
    body,
    one,
    plans,
    check,
    me: { ...actor, revision: tx.revision, plan: tx.plan },
    allow: (ok) => check(ok, 403),
    conflict: (ok) => check(ok, 409),
    str: (key) => body[key],
    num: (key) => body[key],
    event(name, id) {
      if (failAudit) throw Error("audit unavailable");
      tx.events.push([name, id]);
    },
  });
  state = tx;
  return response;
}

const start = { plan: "Pro", revision: 0 };
for (const fields of [
  { outcome: "paid" },
  { simulateFailure: 1 },
  { amount: 0 },
  { plan: "Unknown" },
  { refund: "true" },
  { currency: "USD" },
])
  await assert.rejects(request({ ...start, ...fields }), { status: 400 });
for (const fields of [
  { kind: "buyer" },
  { role: "sales" },
  { status: "pending" },
])
  await assert.rejects(request(start, { ...owner, ...fields }), {
    status: 403,
  });
await assert.rejects(request({ ...start, revision: 1 }), { status: 409 });
await assert.rejects(request(start, owner, true), /audit unavailable/);
assert.equal(state.payments.length, 0);
const paid = await request(start);
assert.deepEqual(await request(start), { ...paid, replayed: true });
await assert.rejects(request({ ...start, simulateFailure: true }), {
  status: 409,
});
await request({ plan: "Pro", revision: 1 });
assert.equal(state.months, 2);
await request({ plan: "Scale", revision: 2, simulateFailure: true });
assert.deepEqual([state.plan, state.months], ["Pro", 2]);
const refund = { plan: "Pro", revision: 3, refund: true };
assert.equal((await request(refund)).outcome, "refunded");
assert.equal(state.plan, "Free");
assert.equal((await request(refund)).replayed, true);
await assert.rejects(request({ ...refund, revision: 4 }), { status: 409 });
await request({ plan: "Scale", revision: 4 });
await request({ plan: "Free", revision: 5 });
assert.equal((await request(start)).replayed, true);
assert.equal(state.plan, "Free");
assert.deepEqual(
  state.events.map(([name]) => name),
  [
    "subscription_started",
    "subscription_renewed",
    "payment_failed",
    "payment_refunded",
    "subscription_started",
    "subscription_cancelled",
  ],
);
const audit = () =>
  reconcileBilling(
    async () => state.payments.map((p) => ({ ...p, expected: state.revision })),
    owner.org,
  );
assert.deepEqual(await audit(), { count: 6, net: 5498 });
const first = state.payments[0];
assert.throws(
  () => reconcile({ ...first, payload: first.payload + " " }),
  /signature/,
);
assert.throws(() => reconcile({ ...first, org: 18 }), /mismatch/);
first.amount++;
await assert.rejects(audit(), /mismatch/);
state.payments.pop();
await assert.rejects(audit(), /count mismatch/);
console.log("Offline sandbox billing checks passed");
