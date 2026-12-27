import { useState } from "react";
import { label } from "../../../backend/growth/plans.js";
import { problem } from "../common.js";
import { Window } from "../shell/Dialog.jsx";
import { day, Loaded, money, useCommand } from "../ui.jsx";
const refusals = {
  same: "You already have this plan.",
  late: "Pay the late renewal before you change the plan.",
  unavailable: "This change is not available. Ask us in Help.",
};
const done = {
  start: "Plan started",
  upgrade: "Plan changed",
  scheduled: "Plan change planned",
  keep: "Your plan continues",
  end_trial: "Trial ended",
};
const each = (price, cycle) => money(price) + (cycle === "annual" ? " a year" : " a month");
function lines({ quote, plan, cycle, sub, provider }) {
  const { kind, due, credit, ends, starts } = quote;
  const now = label(sub.plan),
    next = sub.catalog[plan];
  if (kind === "keep")
    return [
      ["Due now", money(0)],
      ["Plan", now + " continues. The planned change is removed."],
    ];
  if (kind === "end_trial")
    return [
      ["Due now", money(0)],
      ["Trial", "Ends now. You return to Free."],
    ];
  if (kind === "scheduled")
    return [
      ["Due now", money(0)],
      ["Until " + day(starts), "You keep " + now + " with everything in it."],
      [
        "From " + day(starts),
        plan === "Free" ? "Free, with no further payment." : next.label + " for " + each(next[cycle], cycle) + ".",
      ],
    ];
  if (provider)
    return [
      ["Price", each(due, cycle)],
      ["Paid time", "Starts when the payment is confirmed, and lasts one " + (cycle === "annual" ? "year" : "month") + "."],
    ];
  return [
    ["Due now", money(due)],
    ...(credit > 0 ? [["Credit", money(credit) + " for the unused days of " + now + " is already taken off."]] : []),
    ["Paid time", "Today to " + day(ends) + "."],
    ["Next payment", each(next[cycle], cycle) + " on " + day(ends) + "."],
  ];
}
// Shows the exact amount and dates. Nothing changes before the confirmation below.
export function Preview({ plan, cycle, me, sub, api, provider, finish, onClose }) {
  const state = useCommand(api, "subscription_preview", { plan, cycle });
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const next = sub.catalog[plan];
  async function confirm(quote) {
    wait(true);
    fail("");
    try {
      if (provider) await api("provider_checkout", cycle === "annual" ? { plan, cycle } : { plan });
      else await api("subscription_change", { plan, cycle, due: quote.due, revision: me.revision });
    } catch (e) {
      // The amount follows the unused time, so it can change while the window is open.
      if (e.ended) return;
      fail(problem(e));
      state.reload();
      wait(false);
      return;
    }
    onClose();
    finish(provider ? "Checkout preparation pending" : done[quote.kind]);
  }
  const title =
    plan === "Free" ? "Return to Free" : plan === sub.plan && sub.next_plan ? "Keep " + next.label : "Change to " + next.label;
  return (
    <Window title={title} className="preview" onClose={onClose}>
      <Loaded state={state}>
        {(quote) =>
          refusals[quote.kind] ? (
            <p>{refusals[quote.kind]}</p>
          ) : (
            <>
              <dl className="terms">
                {lines({ quote, plan, cycle, sub, provider }).map(([name, text]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
                <div>
                  <dt>Limits</dt>
                  <dd>
                    {next.listings} live listings, {next.seats} seats
                  </dd>
                </div>
              </dl>
              {next.listings < sub.limits.live && (
                <p>
                  You have {sub.limits.live} live listings. After the change, the oldest {next.listings} stay visible. The others
                  are hidden, not deleted.
                </p>
              )}
              {next.seats < sub.limits.people && <p>Nobody is removed from your team. You cannot invite more people.</p>}
              {sub.trial && quote.kind === "start" && <p>Your free trial ends when the paid plan starts.</p>}
              {sub.simulated && <p>Simulator: this records a test payment only. No money moves.</p>}
              {error && <p role="alert">{error}</p>}
              <div className="row">
                <button type="button" className="primary" disabled={busy || state.loading} onClick={() => confirm(quote)}>
                  {provider ? "Prepare checkout" : quote.due > 0 ? "Confirm " + money(quote.due) : "Confirm"}
                </button>
                <button type="button" className="plain" disabled={busy} onClick={onClose}>
                  Not now
                </button>
              </div>
            </>
          )
        }
      </Loaded>
    </Window>
  );
}
