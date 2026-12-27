import { useState } from "react";
import { money } from "../ui.jsx";
const notes = {
  Free: "Test the marketplace before you pay.",
  Starter: "For a first small range.",
  Pro: "For a steady range.",
  Scale: "For a wide catalogue.",
  Enterprise: "For large catalogues and teams, with a contract.",
};
export function Choice({ me, sub, closed, provider, annual, ask, move }) {
  const [cycle, setCycle] = useState(annual ? sub.cycle : "monthly");
  const paid = me.plan !== "Free" && !sub.trial;
  function action(code, plan) {
    const mine = code === me.plan && !sub.trial && (code === "Free" || code === "Enterprise" || cycle === sub.cycle);
    if (mine) return <p className="mine">Your plan</p>;
    if (!plan.offered)
      return (
        <button onClick={() => move("Help")} aria-label={"Ask us about " + plan.label}>
          Ask us
        </button>
      );
    // A contract changes only with us, and a provider cancellation needs a review.
    if (me.plan === "Enterprise" || (code === "Free" && provider)) return null;
    if (sub.next_plan === code && (code === "Free" || sub.next_cycle === cycle)) return <p className="mine">Starts next</p>;
    const text = code === "Free" ? (paid ? "Cancel subscription" : "End the trial") : "Choose " + plan.label;
    return (
      <button disabled={Boolean(closed)} onClick={() => ask({ plan: code, cycle })}>
        {text}
      </button>
    );
  }
  return (
    <section>
      <h2>Plans</h2>
      {me.plan === "Enterprise" && <p>Your contract is agreed with us. Ask us in Help to change it.</p>}
      {closed && <p>{closed}</p>}
      {annual && (
        <fieldset className="cycles">
          <legend>Billing period</legend>
          {[
            ["monthly", "Monthly"],
            ["annual", "Annual"],
          ].map(([value, name]) => (
            <label key={value}>
              <input type="radio" name="cycle" checked={cycle === value} onChange={() => setCycle(value)} />
              {name}
            </label>
          ))}
        </fieldset>
      )}
      <ul className="plan-list">
        {Object.entries(sub.catalog).map(([code, plan]) => (
          <li key={code} data-current={code === me.plan || undefined}>
            <h3>{plan.label}</h3>
            <p className="plan-price">
              {plan.offered ? money(plan[cycle]) : "Price on request"}
              {plan.offered && plan[cycle] > 0 && <span>{cycle === "annual" ? " a year" : " a month"}</span>}
            </p>
            {cycle === "annual" && plan.offered && plan.annual > 0 && plan.annual === plan.monthly * 12 && (
              <p>The same as 12 monthly payments.</p>
            )}
            <p>
              {plan.listings.toLocaleString("en-IN")} live listings, {plan.seats} seats
            </p>
            <p>{notes[code]}</p>
            {action(code, plan)}
          </li>
        ))}
      </ul>
    </section>
  );
}
