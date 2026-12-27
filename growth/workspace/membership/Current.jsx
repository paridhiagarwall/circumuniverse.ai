import { label } from "../../../backend/growth/plans.js";
import { past } from "../common.js";
import { day, money } from "../ui.jsx";
const Usage = ({ name, used, limit, note }) => (
  <div>
    <dt>{name}</dt>
    <dd>
      {used} of {limit}
      <span className="usage-bar" data-full={used >= limit || undefined} aria-hidden="true">
        <span style={{ width: Math.min(100, (used / limit) * 100) + "%" }} />
      </span>
      {note && <small>{note}</small>}
    </dd>
  </div>
);
function Period({ me, sub }) {
  const { catalog } = sub;
  const price = (plan, cycle) =>
    catalog[plan]?.[cycle] ? money(catalog[plan][cycle]) + (cycle === "annual" ? " a year" : " a month") : "";
  if (me.plan === "Free")
    return sub.plan !== "Free" && sub.ends ? (
      <p>
        Your {label(sub.plan)} plan ended on {day(sub.ends)}. Listings over the Free limit are hidden, not deleted.
      </p>
    ) : (
      <p>Free has no end date and no payment.</p>
    );
  if (sub.trial) return <p>Free trial until {day(sub.ends)}. There is no charge. It ends by itself, and you return to Free.</p>;
  if (past(sub.ends))
    return (
      <p className="late">
        Payment is late. It was due on {day(sub.ends)}. Access continues until {day(sub.grace_until)}. The billing date does not
        change.
      </p>
    );
  const span = "Paid period: " + (sub.period_start ? day(sub.period_start) + " to " : "until ") + day(sub.ends) + ". ";
  if (me.plan === "Enterprise") return <p>{span}Your price and terms are in the contract with us.</p>;
  if (sub.next_plan === "Free")
    return <p>{span}You cancelled. The plan stays until that date, and there is no further payment.</p>;
  if (sub.next_plan)
    return (
      <p>
        {span}On {day(sub.ends)} you change to {label(sub.next_plan)} for {price(sub.next_plan, sub.next_cycle || sub.cycle)}.
      </p>
    );
  return (
    <p>
      {span}
      {sub.simulated && "Next payment: " + price(sub.plan, sub.cycle) + " on " + day(sub.ends) + "."}
    </p>
  );
}
export function Current({ me, sub, mayTry, busy, change, ask }) {
  const { limits, grants, trial_offer: offer } = sub;
  const extra = (kind) => grants.filter((g) => g.kind === kind).map((g) => g.amount + " extra until " + day(g.ends));
  const hidden = limits.live - limits.listings;
  return (
    <section>
      <h2>
        {label(me.plan)} {sub.trial ? "trial" : "plan"}
      </h2>
      <Period me={me} sub={sub} />
      {sub.next_plan && (
        <button disabled={busy} onClick={() => ask({ plan: sub.plan, cycle: sub.cycle })}>
          Keep my {label(sub.plan)} plan
        </button>
      )}
      <dl className="usage">
        <Usage name="Live listings" used={limits.live} limit={limits.listings} note={extra("listings").join(", ")} />
        <Usage
          name="Seats"
          used={limits.people + limits.invited}
          limit={limits.seats}
          note={[limits.invited ? limits.invited + " invited" : "", ...extra("seats")].filter(Boolean).join(", ")}
        />
      </dl>
      {hidden > 0 && (
        <p>
          {hidden} {hidden === 1 ? "listing is" : "listings are"} over the limit and hidden from buyers. The oldest{" "}
          {limits.listings} stay visible.
        </p>
      )}
      {mayTry && (
        <div className="try">
          <p>
            Try {label(offer.plan)} free for {offer.days} days. You need no card. It ends by itself. Each business gets one trial.
          </p>
          <button disabled={busy} onClick={() => change("trial_start", {}, "Free trial started")}>
            Start the free trial
          </button>
        </div>
      )}
    </section>
  );
}
