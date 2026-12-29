import { fixture, validateFixture } from "./razorpay-fixture.js";
import { generateKeyPairSync, randomUUID, sign, verify } from "node:crypto";

// A fresh sandbox issuer per process. Only public verification material persists.
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const pem = publicKey.export({ type: "spki", format: "pem" });

function issue(intent, failure) {
  const settlement =
    intent.refund || intent.plan === "Free"
      ? {
          provider: randomUUID(),
          outcome: intent.refund ? "refunded" : "cancelled",
          source: "local",
        }
      : validateFixture(fixture(intent, failure), intent);
  const payload = JSON.stringify({ ...intent, ...settlement });
  return { payload, signature: sign(null, Buffer.from(payload), privateKey) };
}

function verified(receipt, key) {
  if (!verify(null, Buffer.from(receipt.payload), key, receipt.signature))
    throw Error("Invalid sandbox signature");
  return JSON.parse(receipt.payload);
}

// Compare the original signed provider record to the independent payment row.
export function reconcile(row) {
  const data = verified(row, row.public_key);
  if (
    data.provider !== row.provider_id ||
    data.refund !== row.refunded_payment ||
    data.currency !== "INR" ||
    row.payment !== row.id ||
    ["org", "revision", "plan", "amount", "outcome"].some(
      (k) => data[k] !== row[k],
    )
  )
    throw Error("Sandbox ledger mismatch");
  return data;
}

const ledger = `select p.*, r.payment,r.provider_id,r.refunded_payment,
    r.payload,r.signature,r.public_key from payments p
    left join sandbox_receipts r on r.org=p.org and r.revision=p.revision`;

export async function reconcileBilling(rows, org) {
  const records = await rows(
    `select o.revision expected, l.* from organizations o
     left join (${ledger}) l on l.org=o.id where o.id=$1 order by l.revision`,
    org,
  );
  if (
    records.length === 1 &&
    records[0].expected === 0 &&
    records[0].id === null
  )
    return { count: 0, net: 0 };
  if (records[0]?.expected !== records.length)
    throw Error("Sandbox count mismatch");
  let net = 0;
  for (const [index, row] of records.entries()) {
    const data = reconcile(row);
    if (data.org !== org || data.revision !== index)
      throw Error("Sandbox revision gap");
    if (data.outcome !== "failed") net += data.amount;
  }
  return { count: records.length, net };
}

// Writes one signed sandbox payment and checks it against its own row. Never contacts a provider.
export async function recordPayment({ one, conflict, org, revision, plan, amount, refund = null, failed = false, ...terms }) {
  const intent = { org, revision, plan, amount, currency: "INR", refund, ...terms };
  const receipt = issue(intent, failed);
  const data = verified(receipt, publicKey);
  conflict(Object.keys(intent).every((k) => intent[k] === data[k]));
  const { id } = await one(
    "insert into payments(org,plan,amount,revision,outcome) values($1,$2,$3,$4,$5) returning id",
    org, plan, amount, revision, data.outcome,
  );
  await one(
    `insert into sandbox_receipts(org,revision,payment,provider_id,refunded_payment,
      payload,signature,public_key) values($1,$2,$3,$4,$5,$6,$7,$8)`,
    org, revision, id, data.provider, refund, receipt.payload, receipt.signature, pem,
  );
  reconcile(await one(ledger + " where p.org=$1 and p.revision=$2", org, revision));
  return { id, outcome: data.outcome };
}

// Caller holds the organization row lock until commit, including event insertion.
export async function billing({
  action,
  body,
  one,
  event,
  me,
  check,
  allow,
  conflict,
  str,
  num,
  plans,
}) {
  allow(
    me?.role === "owner" && me.kind === "supplier" && me.status === "verified",
  );
  check(
    action === "billing" &&
      Object.keys(body).every((k) =>
        ["plan", "revision", "simulateFailure", "refund", "currency"].includes(
          k,
        ),
      ),
  );
  const { simulateFailure = false, refund = false, currency = "INR" } = body;
  const plan = str("plan"),
    revision = num("revision", 0),
    org = me.org;
  check(
    Object.hasOwn(plans, plan) &&
      currency === "INR" &&
      typeof simulateFailure === "boolean" &&
      typeof refund === "boolean" &&
      !(simulateFailure && refund) &&
      (plan !== "Free" || (!refund && !simulateFailure)),
  );

  const result = (id, outcome, replayed) => ({
    ok: true,
    id,
    outcome,
    revision: revision + 1,
    replayed,
  });
  conflict(revision <= me.revision);
  const lookup = () =>
    one(ledger + " where p.org=$1 and p.revision=$2", org, revision);
  if (revision < me.revision) {
    const prior = await lookup();
    conflict(prior?.payload);
    const data = reconcile(prior);
    conflict(
      data.plan === plan &&
        (data.outcome === "failed") === simulateFailure &&
        (data.outcome === "refunded") === refund,
    );
    return result(prior.id, data.outcome, true);
  }

  // A trial has nothing to renew. The same plan starts as a new purchase.
  const renewal = plan === me.plan && plan !== "Free" && !me.trial;
  conflict(plan !== "Free" || me.plan !== "Free");
  let source = null,
    amount = plans[plan][0];
  if (refund) {
    conflict(renewal);
    const last = await one(
      ledger +
        ` where p.org=$1 and p.outcome!='failed' and p.amount<>0
      order by p.revision desc limit 1`,
      org,
    );
    conflict(last?.payload && last.plan === plan && last.outcome === "paid");
    reconcile(last);
    source = last.id;
    amount = -last.amount;
  }

  const { id, outcome } = await recordPayment({ one, conflict, org, revision, plan, amount, refund: source, failed: simulateFailure });

  const next = refund ? "Free" : plan;
  conflict(
    (await one(
      "select apply_fixture_entitlement($1,$2,$3,$4) id",
      revision,
      outcome === "failed",
      next,
      renewal,
    ))?.id,
  );
  const name = simulateFailure
    ? "payment_failed"
    : refund
      ? "payment_refunded"
      : plan === "Free"
        ? "subscription_cancelled"
        : renewal
          ? "subscription_renewed"
          : me.plan === "Free"
            ? "subscription_started"
            : plan === "Scale"
              ? "subscription_upgraded"
              : "subscription_downgraded";
  await event(name, id);
  return result(id, outcome, false);
}
