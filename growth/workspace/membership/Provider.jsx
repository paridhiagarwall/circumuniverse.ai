import { useState } from "react";
import { label } from "../../../backend/growth/plans.js";
import { ReviewHistory } from "../billing-reviews.jsx";
import { past, providerMode, reviewNotice } from "../common.js";
import { Window } from "../shell/Dialog.jsx";
import { Field, day, money } from "../ui.jsx";
const statuses = {
  active: "Active",
  pending: "Payment pending",
  halted: "Payment needs attention",
  created: "Awaiting payment",
  authenticated: "Payment method confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  expired: "Expired",
  paused: "Paused",
  needs_review: "Needs review",
};
const states = {
  queued: "Preparing checkout",
  working: "Preparing checkout",
  ready: "Checkout ready",
  uncertain: "Needs review",
  failed: "Preparation failed",
};
// Only the provider's own payment address becomes a link.
function payLink(intent, checkout, paidNow) {
  if (paidNow || checkout.mode !== "razorpay_test" || intent.state !== "ready") return null;
  try {
    const url = new URL(intent.url);
    return url.protocol === "https:" && url.hostname === "rzp.io" && !url.port && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function Intent({ intent, payments, link, busy, form, change }) {
  const [asking, ask] = useState(false);
  const covered = payments.some((p) => !past(p.period_end));
  // The server allows this for a checkout that nobody paid, or that the provider stopped.
  const blocked = intent.state === "ready" && [null, "created", "halted"].includes(intent.provider_status ?? null) && !covered;
  const status = ["pending", "halted"].includes(intent.provider_status)
    ? statuses[intent.provider_status]
    : states[intent.state] || (payments.length ? "Subscription closed" : "Checkout closed");
  return (
    <article data-testid="checkout-intent">
      <h3>
        {label(intent.plan)} · {status}
      </h3>
      <p>{day(intent.created)}</p>
      {intent.state === "uncertain" && (
        <p>Contact support before trying another checkout. The previous request may have succeeded.</p>
      )}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer">
          Open test checkout
        </a>
      )}
      {blocked && (
        <button disabled={busy} onClick={() => ask(true)}>
          Start over
        </button>
      )}
      {asking && (
        <Window title="Start over" className="preview" onClose={() => ask(false)}>
          <p>This closes the {label(intent.plan)} checkout. You can then choose a plan again.</p>
          <p>Do not pay on the old link after this. A late payment there does not open a plan. Our staff must check it first.</p>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => {
                ask(false);
                change("provider_checkout_abandon", { intent: intent.id }, "Checkout closed. Choose a plan to start again.");
              }}
            >
              Close this checkout
            </button>
            <button type="button" className="plain" onClick={() => ask(false)}>
              Not now
            </button>
          </div>
        </Window>
      )}
      {(intent.state === "ready" || (intent.state === "closed" && payments.length > 0)) && (
        <>
          <p>{reviewNotice}</p>
          {form(
            "provider_review_request",
            "Request cancellation review",
            <Field name="reason" label="Cancellation review reason" maxLength={300} />,
            { kind: "cancellation", intent: intent.id },
            null,
            "Cancellation review requested; renewals and access unchanged",
          )}
          {payments.length > 0 &&
            form(
              "provider_review_request",
              "Request refund review",
              <>
                <Field
                  name="payment"
                  label="Payment for refund review"
                  options={payments.map((p) => ({
                    value: p.payment_id,
                    label: `${label(p.plan)} · ${p.currency} ${(Number(p.amountminor) / 100).toLocaleString("en-IN")} · Paid access until ${day(p.period_end)}`,
                  }))}
                />
                <Field name="reason" label="Refund review reason" maxLength={300} />
              </>,
              { kind: "refund", intent: intent.id },
              null,
              "Refund review requested; no refund issued and access unchanged",
            )}
        </>
      )}
    </article>
  );
}
export function Provider({ me, data, busy, load, filter, form, change }) {
  const { checkout } = data;
  const settlements = checkout.settlements || [];
  const intents = [...(checkout.intents || [])].sort((a, b) => Date.parse(b.created) - Date.parse(a.created)).slice(0, 25);
  const paidNow = me.plan !== "Free" && !me.trial && !past(me.ends);
  const enabled = providerMode(checkout);
  return (
    <>
      <section>
        <h2>Checkout</h2>
        <p>
          {{
            provider_fixture: "Offline provider fixture · No real charges or outbound checkout links.",
            razorpay_test: "Razorpay test checkout · Test payments only.",
          }[checkout.mode] || "Provider checkout unavailable."}
        </p>
        {enabled && (
          <p>
            Billing status:{" "}
            {checkout.billing_status ? statuses[checkout.billing_status] || "Status unavailable" : "No subscription"}
          </p>
        )}
        <p>Payment confirmation can take a moment. Refresh membership to check the latest status.</p>
        <button disabled={busy} onClick={() => load(filter)}>
          Refresh membership
        </button>
      </section>
      <section aria-label="Checkout intents">
        <h2>Recent checkouts · newest 25</h2>
        {!intents.length && <p>No checkouts.</p>}
        {intents.map((intent) => (
          <Intent
            key={intent.id}
            intent={intent}
            payments={settlements.filter((p) => p.intent === intent.id)}
            link={payLink(intent, checkout, paidNow)}
            busy={busy}
            form={form}
            change={change}
          />
        ))}
      </section>
      <section aria-label="Settlements">
        <h2>Payments</h2>
        {!settlements.length && <p>No payments.</p>}
        {settlements.map((s) => (
          <article key={s.payment_id} data-testid="checkout-settlement">
            <strong>{Number(s.refundedminor) ? "paid, " + money(Number(s.refundedminor) / 100) + " refunded" : "paid"}</strong>
            <p>
              {label(s.plan)} · {money(Number(s.amountminor) / 100)} · Paid access until {day(s.period_end)}
            </p>
          </article>
        ))}
      </section>
      {enabled && <ReviewHistory checkout={checkout} form={form} />}
    </>
  );
}
