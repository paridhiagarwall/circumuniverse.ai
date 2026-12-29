import { useState } from "react";
import { chosenPlan, openIntent, providerMode as isProvider } from "./common.js";
import { Choice } from "./membership/Choice.jsx";
import { Current } from "./membership/Current.jsx";
import { Preview } from "./membership/Preview.jsx";
import { Provider } from "./membership/Provider.jsx";
import { History, Simulator } from "./membership/Simulator.jsx";
import { Loaded, useCommand } from "./ui.jsx";
import "./membership/membership.css";
// Every amount and date comes from the server. This page never calculates a price.
export function Membership(kit) {
  const { me, data, api, act, busy, move, load, tell, filter } = kit;
  const { checkout } = data;
  const state = useCommand(api, "subscription");
  const provider = isProvider(checkout);
  const paid = me.plan !== "Free" && !me.trial;
  // One provider checkout at a time, and a paid plan there changes only after a review.
  const closed = !provider
    ? ""
    : checkout.available !== true
      ? "Checkout is not available now."
      : paid
        ? "You have a paid plan. A plan change needs a review: use the request form of your checkout below."
        : openIntent(checkout)
          ? "You have an open checkout below. Pay it, or start over if it is blocked."
          : "";
  const [asking, ask] = useState(() =>
    filter.plan && me.plan === "Free" && !closed ? { plan: filter.plan, cycle: "monthly" } : null,
  );
  const change = async (action, body, message) => {
    const done = await act(action, body, null, message);
    state.reload();
    return done;
  };
  // A new plan answers the choice from the pricing page.
  const finish = async (message) => {
    chosenPlan.set(null);
    await load(filter);
    state.reload();
    tell(message);
  };
  const mayTry = (sub) =>
    me.plan === "Free" &&
    !sub.trial_started &&
    sub.trial_offer.days > 0 &&
    !data.payments.some((p) => p.outcome === "paid") &&
    !checkout.intents?.some((i) => i.state !== "failed");
  return (
    <Loaded state={state}>
      {(sub) => (
        <>
          {sub.simulated && (
            <p className="mode">
              <strong>Simulator active.</strong> This is a test environment. No card is charged and no money moves.
            </p>
          )}
          <Current me={me} sub={sub} mayTry={mayTry(sub)} busy={busy} change={change} ask={ask} />
          <Choice
            me={me}
            sub={sub}
            closed={closed}
            provider={provider}
            annual={!provider || checkout.annual}
            ask={ask}
            move={move}
          />
          {asking && (
            <Preview
              key={asking.plan + asking.cycle}
              {...asking}
              me={me}
              sub={sub}
              api={api}
              provider={provider}
              finish={finish}
              onClose={() => ask(null)}
            />
          )}
          {sub.simulated ? (
            <>
              <Simulator me={me} sub={sub} payments={data.payments} busy={busy} change={change} />
              <History sub={sub} payments={data.payments} />
            </>
          ) : (
            <Provider {...kit} change={change} />
          )}
        </>
      )}
    </Loaded>
  );
}
