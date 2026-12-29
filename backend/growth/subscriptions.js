// Plan changes, trials and staff-granted allowances. SQL calculates every amount and date.
import { recordPayment } from "./billing.js";
import { planCatalog } from "./plans.js";
const seller = ({ me, allow }) => allow(me.role === "owner" && me.kind === "supplier" && me.status === "verified");
const cycles = ["monthly", "annual"];
function choice({ body, check }) {
  const cycle = body.cycle ?? "monthly";
  check(typeof body.plan === "string" && Object.hasOwn(planCatalog, body.plan) && cycles.includes(cycle), 400, "Choose a plan");
  check(planCatalog[body.plan].offered, 409, planCatalog[body.plan].label + " has no public price. Ask us through Help.");
  return [body.plan, cycle];
}
const messages = {
  late: "Pay the late renewal before you change the plan",
  same: "You already have this plan",
  unavailable: "This change is not available",
};
const eventNames = { start: "subscription_started", upgrade: "subscription_upgraded", keep: "subscription_kept", end_trial: "trial_ended" };
export const subscriptions = {
  async subscription(c) {
    seller(c);
    const org = await c.one("select plan,ends,grace_until,cycle,period_start,next_plan,next_cycle,trial,trial_started from organizations where id=$1", c.org);
    return {
      ...org,
      current: c.me.plan,
      catalog: planCatalog,
      limits: await c.one("select * from my_limits()"),
      grants: await c.rows("select kind,amount,ends from plan_grants where org=$1 and revoked is null and ends>now() order by ends", c.org),
      trial_offer: await c.one("select trial_days days,trial_plan plan from billing_settings"),
      simulated: c.checkout.mode === "fixture",
    };
  },
  async subscription_preview(c) {
    seller(c);
    return c.one("select * from subscription_quote($1,$2)", ...choice(c));
  },
  // The caller confirms the exact amount it saw. A changed amount is refused.
  async subscription_change(c) {
    seller(c);
    c.check(c.checkout.mode === "fixture", 409, "Use the checkout for paid plans");
    const [plan, cycle] = choice(c), revision = c.num("revision", 0);
    c.conflict(revision === c.me.revision);
    const quote = await c.one("select * from subscription_quote($1,$2)", plan, cycle);
    c.check(!messages[quote.kind], 409, messages[quote.kind]);
    if (["start", "upgrade"].includes(quote.kind)) c.check(c.body.due === quote.due, 409, "The amount changed. Check it again.");
    // Every step writes one sandbox record, because the ledger has one row for each revision.
    const { id } = await recordPayment({ one: c.one, conflict: c.conflict, org: c.org, revision, plan, amount: quote.due, cycle, kind: quote.kind });
    c.conflict((await c.one("select subscription_apply($1,$2,$3,$4) id", revision, quote.kind, plan, cycle)).id);
    await c.event(eventNames[quote.kind] ?? (plan === "Free" ? "subscription_cancelled" : "subscription_downgraded"), id);
    return { ok: true, id, ...quote };
  },
  async subscription_renew(c) {
    seller(c);
    c.check(c.checkout.mode === "fixture", 409, "The payment provider renews paid plans");
    c.check(["paid", "failed"].includes(c.body.outcome));
    const revision = c.num("revision", 0), failed = c.body.outcome === "failed";
    c.conflict(revision === c.me.revision);
    const org = await c.one("select plan,cycle,next_plan,next_cycle from organizations where id=$1", c.org);
    const plan = org.next_plan ?? org.plan, cycle = org.next_cycle ?? org.cycle, amount = planCatalog[plan][cycle];
    c.check(plan !== "Free" && amount, 409, "This plan does not renew");
    const { id } = await recordPayment({ one: c.one, conflict: c.conflict, org: c.org, revision, plan, amount, failed, cycle, kind: "renew" });
    c.conflict((await c.one("select subscription_apply($1,$2,$3,$4) id", revision, failed ? "renew_failed" : "renew", plan, cycle)).id);
    await c.event(failed ? "payment_failed" : "subscription_renewed", id);
    return { ok: true, id };
  },
  async trial_start(c) {
    seller(c);
    const { until } = await c.one("select start_trial() until");
    c.check(until, 409, "The free trial is not available for this business");
    await c.event("trial_started", c.org);
    return { ok: true, until };
  },
  async plan_grant(c) {
    c.allow(c.can("billing.decide"));
    const { body, check } = c, days = c.num("days", 1, 730);
    check(["listings", "seats"].includes(body.kind));
    check((await c.one("select is_supplier($1) ok", c.num("org"))).ok, 404, "Business unavailable");
    const grant = await c.one("insert into plan_grants(org,kind,amount,ends,reason,actor) values($1,$2,$3,now()+$4*interval '1 day',$5,$6) returning id", body.org, body.kind, c.num("amount", 1, 1000), days, c.str("reason", 300), c.me.id);
    await c.event("plan_granted", grant.id);
    return grant;
  },
  async plan_grant_end(c) {
    c.allow(c.can("billing.decide"));
    c.conflict(await c.one("update plan_grants set revoked=now() where id=$1 and revoked is null returning id", c.id()));
    return c.event("plan_grant_ended", c.id());
  },
  async plan_enterprise(c) {
    c.allow(c.can("billing.decide"));
    const { until } = await c.one("select assign_enterprise($1,$2) until", c.num("org"), c.num("months", 1, 36));
    c.check(until, 409, "This business cannot get a contract now");
    await c.event("enterprise_assigned", c.body.org);
    return { ok: true, until };
  },
};
