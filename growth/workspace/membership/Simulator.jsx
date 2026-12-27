import { useState } from "react";
import { label } from "../../../backend/growth/plans.js";
import { Window } from "../shell/Dialog.jsx";
import { day, money } from "../ui.jsx";
// Stands in for events that a payment provider sends.
export function Simulator({ me, sub, payments, busy, change }) {
  const [refunding, refund] = useState(false);
  const renews =
    me.plan !== "Free" && !sub.trial && sub.next_plan !== "Free" && sub.catalog[sub.next_plan || sub.plan].monthly > 0;
  const last = payments.find((p) => p.outcome !== "failed" && p.amount !== 0);
  const refundable = !sub.trial && last?.outcome === "paid" && last.plan === me.plan;
  if (!renews && !refundable) return null;
  const renew = (outcome, message) => change("subscription_renew", { outcome, revision: me.revision }, message);
  return (
    <section>
      <h2>Simulator controls</h2>
      <p>The simulator does not renew a plan by itself. These buttons stand in for the payment provider.</p>
      <div className="row">
        {renews && (
          <>
            <button disabled={busy} onClick={() => renew("paid", "Simulated renewal recorded")}>
              Simulate a paid renewal
            </button>
            <button disabled={busy} onClick={() => renew("failed", "Simulated failed payment recorded")}>
              Simulate a failed renewal
            </button>
          </>
        )}
        {refundable && (
          <button disabled={busy} onClick={() => refund(true)}>
            Simulate a refund
          </button>
        )}
      </div>
      {refunding && (
        <Window title="Simulate a refund" className="preview" onClose={() => refund(false)}>
          <p>
            This records a test refund of {money(last.amount)}. The {label(me.plan)} plan ends now, and you return to Free.
          </p>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => {
                refund(false);
                change("billing", { plan: me.plan, revision: me.revision, refund: true }, "Simulated refund recorded");
              }}
            >
              Refund {money(last.amount)}
            </button>
            <button type="button" className="plain" onClick={() => refund(false)}>
              Not now
            </button>
          </div>
        </Window>
      )}
    </section>
  );
}
const outcomes = { paid: "Paid", failed: "Payment failed", refunded: "Refunded", cancelled: "Cancelled" };
export function History({ sub, payments }) {
  return (
    <section>
      <h2>History</h2>
      {sub.trial_started && <p>Your free trial started on {day(sub.trial_started)}.</p>}
      {payments.length ? (
        <div className="scroll" role="region" aria-label="Test payments" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Plan</th>
                <th scope="col">Result</th>
                <th scope="col">Test amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{day(p.created)}</th>
                  <td>{label(p.plan)}</td>
                  <td>{p.amount || p.outcome === "cancelled" ? outcomes[p.outcome] || p.outcome : "Plan change, nothing due"}</td>
                  <td>{p.amount < 0 ? "−" + money(-p.amount) : money(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No payments yet.</p>
      )}
    </section>
  );
}
