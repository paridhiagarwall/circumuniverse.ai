import { useState } from "react";
import { day, Loaded, money, useCommand } from "../ui.jsx";
import { words } from "./graph.js";
import { Notice, Select } from "./parts.jsx";
import { useAction } from "./useAction.js";
const stages = ["unverified", "onboarding", "active", "at_risk", "dormant", "suspended"];
const facts = {
  plan: "Plan", billing: "Billing state", days_since_signup: "Days since signup", days_since_activity: "Days since activity", onboarding: "Onboarding %",
  listings: "Live listings", inquiries: "Inquiries", unanswered: "Unanswered inquiries", requests: "Requests", quotations: "Quotations", orders: "Orders", campaigns: "Campaigns",
};
const List = ({ title, items, empty, children }) => (
  <section aria-label={title}>
    <h3>{title}</h3>
    {items.length ? <ul className="thread">{items.map(children)}</ul> : <p>{empty}</p>}
  </section>
);
function FollowUps({ api, onOpen }) {
  const state = useCommand(api, "follow_ups"), action = useAction();
  return (
    <section aria-label="Open follow-ups">
      <h3>Open follow-ups</h3>
      <Notice action={action} />
      <Loaded state={state} empty={(d) => !d.follow_ups.length && <p>No open follow-ups.</p>}>
        {(d) => (
          <ul className="thread">
            {d.follow_ups.map((f) => (
              <li key={f.id} className="row">
                <span>{f.title}<br /><small>{f.name} · {day(f.created)}</small></span>
                <span className="actions">
                  <button className="quiet" aria-label={"Open " + f.name} onClick={() => onOpen(f.org)}>Open</button>
                  <button aria-label={`Mark done: ${f.title}, ${f.name}`} disabled={action.busy} onClick={async () => { if (await action.go(() => api("follow_up_done", { id: f.id }), "Follow-up closed")) state.reload(); }}>Done</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </section>
  );
}
function Customer({ api, id, onBack }) {
  const state = useCommand(api, "customer_detail", { id });
  return (
    <>
      <button className="quiet" onClick={onBack}>Back to customers</button>
      <Loaded state={state}>
        {(c) => (
          <>
            <section>
              <h2>{c.name}</h2>
              <p>{words(c.facts.kind)} · {c.facts.city} · {words(c.facts.status)} · Joined {day(c.created)}. This view was recorded in the audit log.</p>
              <h3>Health {c.facts.health} of 100 · {words(c.facts.lifecycle)}</h3>
              <ul>{c.facts.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              <dl className="stats">
                {Object.entries(facts).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{words(c.facts[key])}</dd></div>)}
              </dl>
            </section>
            <section aria-label="Contact and consent">
              <h3>Contact and consent</h3>
              <ul>{c.members.map((m, n) => <li key={n}>{m.email} · {m.role}{m.disabled ? " · disabled" : ""}</li>)}</ul>
              <p>Guidance messages: {c.guidance ? "on" : "turned off by the customer"}. {c.facts.kind === "buyer" && `Email shared with a supplier by consent: ${c.emails_shared} times.`}</p>
            </section>
            <List title="Timeline" items={c.timeline} empty="No events in the last 180 days.">{(e, n) => <li key={n}>{words(e.name)} · {day(e.at)}{e.source === "client" ? " · interface" : ""}</li>}</List>
            <List title="Journeys" items={c.journeys} empty="Not in any journey yet.">{(r, n) => <li key={n}>{r.name} · {r.state} · {day(r.started)}{r.reason ? " · " + r.reason : ""}</li>}</List>
            <List title="Follow-ups" items={c.follow_ups} empty="No follow-ups.">{(f) => <li key={f.id}>{f.title} · {f.done ? "done " + day(f.done) : "open"}</li>}</List>
            {c.tickets && <List title="Support tickets" items={c.tickets} empty="No tickets.">{(t) => <li key={t.id}>{t.subject} · {t.status}</li>}</List>}
            <List title="Campaigns" items={c.campaigns} empty="No campaigns.">{(k) => <li key={k.id}>{k.title} · {k.status} · Budget {money(k.budget)}</li>}</List>
          </>
        )}
      </Loaded>
    </>
  );
}
export function Customers({ api }) {
  const [filter, setFilter] = useState({ q: "", lifecycle: "", health: "", page: 0 }), [open, setOpen] = useState(null);
  const state = useCommand(api, "customers_list", filter);
  if (open) return <Customer api={api} id={open} onBack={() => setOpen(null)} />;
  const change = (part) => setFilter({ ...filter, page: 0, ...part });
  return (
    <>
      <div className="bar"><h2>Customers</h2></div>
      <FollowUps api={api} onOpen={setOpen} />
      <section>
        <form className="fields" onSubmit={(e) => { e.preventDefault(); change({ q: new FormData(e.currentTarget).get("q") }); }}>
          <label>Name or city<input name="q" type="search" maxLength={100} /></label>
          <Select label="Lifecycle" value={filter.lifecycle} onChange={(lifecycle) => change({ lifecycle })} options={[{ value: "", label: "All" }, ...stages.map((value) => ({ value, label: words(value) }))]} />
          <Select label="Health" value={filter.health} onChange={(health) => change({ health })} options={[{ value: "", label: "All" }, { value: "risk", label: "At risk, below 40" }, { value: "watch", label: "Watch, 40 to 69" }, { value: "healthy", label: "Healthy, 70 or more" }]} />
          <button>Search</button>
        </form>
        <Loaded state={state} empty={(d) => !d.customers.length && <p>No customers match.</p>}>
          {(d) => (
            <>
              <ul className="thread">
                {d.customers.map((c) => (
                  <li key={c.id} className="row">
                    <span><strong>{c.name}</strong><br /><small>{c.facts.kind} · {c.facts.city} · {words(c.facts.lifecycle)} · Health {c.facts.health}. {c.facts.reasons[0]}</small></span>
                    <button className="quiet" aria-label={"Open " + c.name} onClick={() => setOpen(c.id)}>Open</button>
                  </li>
                ))}
              </ul>
              <div className="actions">
                <button className="quiet" disabled={!filter.page} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>Previous</button>
                <button className="quiet" disabled={!d.more} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Next</button>
              </div>
            </>
          )}
        </Loaded>
      </section>
    </>
  );
}
