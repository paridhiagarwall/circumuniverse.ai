import React from "react";
import { ReviewHistory } from "./billing-reviews.jsx";
import { providerMode as isProvider, reviewNotice, rolesOf } from "./common.js";
import { Field, day, money } from "./ui.jsx";
export function Membership({ me, data, busy, act, load, filter, form, button }) {
  const { mine, plans, checkout } = data;
  const { owner, verified } = rolesOf(me);
  const providerMode = isProvider(checkout);
  const intents = [...(checkout?.intents || [])].sort((a, b) => Date.parse(b.created) - Date.parse(a.created)).slice(0, 25);
  const settlements = checkout?.settlements || [];
  const billingLabels = {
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
    none: "No subscription",
    no_subscription: "No subscription",
  };
  const billingStatus = checkout?.billing_status
    ? billingLabels[checkout.billing_status] || "Status unavailable"
    : "No subscription";
  const activeIntent = intents.some((i) => ["pending", "queued", "working", "ready", "uncertain"].includes(i.state));
  const inGrace = Date.parse(me?.ends) <= Date.now() && Date.parse(me?.grace_until) > Date.now();
  const activePlan = me?.plan !== "Free" && Date.parse(me?.ends) > Date.now();
  function checkoutLink(intent) {
    if (activePlan || checkout?.mode !== "razorpay_test" || intent.state !== "ready") return null;
    try {
      const url = new URL(intent.url);
      return url.protocol === "https:" && url.hostname === "rzp.io" && !url.port && !url.username && !url.password
        ? url.href
        : null;
    } catch {
      return null;
    }
  }
  return (
    <>
      {owner && checkout?.mode === "fixture" && (
        <>
          <section>
            <h2>{me.plan} plan</h2>
            <p>
              {mine.filter((l) => l.published).length} of {plans[me.plan]?.[1] ?? "your agreed number of"} listings shown on this
              page (partial count) · Razorpay test simulation · No real charges. Paid access lasts one month. Plan changes take
              effect immediately. Downgrades keep the oldest listings within the limit.
            </p>
            <div className="chips">
              {me.plan !== "Free" && (
                <>
                  {button(
                    "Renew one month",
                    "billing",
                    { plan: me.plan, revision: me.revision },
                    "Simulated renewal recorded",
                    "Renew this sandbox subscription?",
                  )}
                  {button(
                    "Refund latest payment",
                    "billing",
                    { plan: me.plan, revision: me.revision, refund: true },
                    "Simulated refund recorded",
                    "Refund the last payment and return to Free?",
                  )}
                </>
              )}
              {Object.entries(plans).map(
                ([plan, [amount, count]]) =>
                  plan !== me.plan && (
                    <React.Fragment key={plan}>
                      {button(
                        plan === "Free" ? "Cancel subscription" : plan + " · " + money(amount) + "/mo · " + count + " listings",
                        "billing",
                        {
                          plan,
                          revision: me.revision,
                        },
                        "Sandbox plan updated",
                        "Confirm simulated plan change to " + plan + "?",
                      )}
                    </React.Fragment>
                  ),
              )}
            </div>
          </section>
          {data.payments.map((p) => (
            <section key={p.id}>
              Sandbox #{p.id} · {p.plan} · {money(p.amount)} · {p.outcome}
            </section>
          ))}
        </>
      )}
      {owner && checkout?.mode !== "fixture" && (
        <>
          <section>
            <h2>{me.plan} plan</h2>
            <p>
              {checkout?.mode === "provider_fixture"
                ? "Offline provider fixture · No real charges or outbound checkout links."
                : checkout?.mode === "razorpay_test"
                  ? "Razorpay test checkout · Test payments only."
                  : "Provider checkout unavailable."}
            </p>
            {providerMode && <p>Billing status: {billingStatus}</p>}
            {inGrace && (
              <p role="status">
                Payment is late. Access continues until {day(me.grace_until)}. The billing date does not change.
              </p>
            )}
            <p>Payment confirmation can take a moment. Refresh membership to check the latest status.</p>
            <button disabled={busy} onClick={() => load(filter)}>
              Refresh membership
            </button>
            {providerMode &&
              Object.entries(plans)
                .filter(([plan]) => ["Pro", "Scale"].includes(plan))
                .map(([plan, [amount]]) => (
                  <button
                    key={plan}
                    disabled={busy || checkout.available !== true || !verified || activeIntent || activePlan}
                    onClick={() => act("provider_checkout", { plan }, null, "Checkout preparation pending")}
                  >
                    Prepare {plan} checkout · {money(amount)}/mo
                  </button>
                ))}
            {checkout?.available !== true && <p>Checkout preparation unavailable.</p>}
            {activeIntent && (
              <p>
                A checkout or subscription already exists. Refresh its status. Closed or uncertain requests require support review
                before another checkout.
              </p>
            )}
            {activePlan && <p>Changes to another active plan are unavailable.</p>}
          </section>
          <section aria-label="Checkout intents">
            <h2>Recent checkouts · newest 25</h2>
            {!intents.length && <p>No checkouts.</p>}
            {intents.map((intent) => {
              const link = checkoutLink(intent);
              const status = ["pending", "halted"].includes(intent.provider_status)
                ? billingLabels[intent.provider_status]
                : {
                    pending: "Payment pending",
                    halted: "Payment needs attention",
                    queued: "Preparing checkout",
                    working: "Preparing checkout",
                    ready: "Checkout ready",
                    uncertain: "Needs review",
                    failed: "Preparation failed",
                    closed: "Subscription closed",
                  }[intent.state] || "Pending";
              return (
                <article key={intent.id} data-testid="checkout-intent">
                  <h3>
                    {intent.plan} · {status}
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
                  {providerMode && ["ready", "closed"].includes(intent.state) && (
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
                      {(() => {
                        const payments = settlements.filter((payment) => payment.intent === intent.id);
                        return (
                          payments.length > 0 &&
                          form(
                            "provider_review_request",
                            "Request refund review",
                            <>
                              <Field
                                name="payment"
                                label="Payment for refund review"
                                options={payments.map((payment) => ({
                                  value: payment.payment_id,
                                  label:
                                    payment.plan +
                                    " · " +
                                    payment.currency +
                                    " " +
                                    (Number(payment.amountminor) / 100).toLocaleString("en-IN") +
                                    " · Paid access until " +
                                    day(payment.period_end),
                                }))}
                              />
                              <Field name="reason" label="Refund review reason" maxLength={300} />
                            </>,
                            { kind: "refund", intent: intent.id },
                            null,
                            "Refund review requested; no refund issued and access unchanged",
                          )
                        );
                      })()}
                    </>
                  )}
                </article>
              );
            })}
          </section>
          <section aria-label="Settlements">
            <h2>Payments</h2>
            {!settlements.length && <p>No payments.</p>}
            {settlements.map((settlement) => (
              <article key={settlement.payment_id} data-testid="checkout-settlement">
                <strong>
                  {Number(settlement.refundedminor)
                    ? "paid, " + money(Number(settlement.refundedminor) / 100) + " refunded"
                    : "paid"}
                </strong>
                <p>
                  {settlement.plan} · {money(Number(settlement.amountminor) / 100)} · Paid access until{" "}
                  {day(settlement.period_end)}
                </p>
              </article>
            ))}
          </section>
          {providerMode && <ReviewHistory checkout={checkout} form={form} />}
        </>
      )}
    </>
  );
}
