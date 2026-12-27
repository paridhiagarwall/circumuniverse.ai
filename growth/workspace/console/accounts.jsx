import { useEffect, useRef, useState } from "react";
import { Loaded, day, useCommand } from "../ui.jsx";
import { Form, Input, Stats } from "./parts.jsx";
import { ResetAuthenticator } from "./recovery.jsx";
import { time, words } from "./text.js";
export function Accounts({ me, api, run, busy }) {
  const [search, setSearch] = useState({ q: "", city: "", status: "", kind: "", page: 0 }), [open, setOpen] = useState(null);
  const state = useCommand(api, "accounts_search", search);
  if (open) return <Account id={open} me={me} api={api} run={run} busy={busy} close={() => { setOpen(null); state.reload(); }} />;
  return (
    <>
      <section>
        <Form label="Search" onSend={(values) => { setSearch({ ...values, page: 0 }); }}>
          <Input name="q" label="Business name" maxLength={100} defaultValue={search.q} />
          <Input name="city" label="City" maxLength={60} defaultValue={search.city} />
          <Input name="status" label="Status" defaultValue={search.status} options={[{ value: "", label: "All" }, "pending", "verified", "rejected", "suspended", "closed"]} />
          <Input name="kind" label="Type" defaultValue={search.kind} options={[{ value: "", label: "All" }, "supplier", "buyer"]} />
        </Form>
      </section>
      <Loaded state={state} empty={(d) => !d.accounts.length && <p>No business matches this search.</p>}>
        {(d) => (
          <>
            {d.accounts.map((a) => (
              <section key={a.id}>
                <h2>{a.name}</h2>
                <p>{words(a.kind)} · {a.city} · {words(a.status)} · {a.plan} plan</p>
                {a.email && <p>{a.email}</p>}
                <button onClick={() => setOpen(a.id)}>Open {a.name}</button>
              </section>
            ))}
            <div className="chips">
              {search.page > 0 && <button onClick={() => setSearch({ ...search, page: search.page - 1 })}>Previous page</button>}
              {d.more && <button onClick={() => setSearch({ ...search, page: search.page + 1 })}>Next page</button>}
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}
function Account({ id, me, api, run, busy, close }) {
  const state = useCommand(api, "account_detail", { id }), can = (p) => me.permissions.includes(p);
  const back = useRef(null);
  useEffect(() => back.current?.focus(), []);
  const act = async (action, body, message) => {
    const ok = await run(action, body, null, message);
    if (ok) state.reload();
    return ok;
  };
  return (
    <>
      <p><button ref={back} onClick={close}>Back to accounts</button></p>
      <Loaded state={state}>
        {(a) => {
          const next = { verified: ["suspend", "Suspend business", "Business suspended"], suspended: ["restore", "Restore business", "Business restored"] }[a.status];
          return (
            <>
              <section>
                <h2>{a.name}</h2>
                <p>{words(a.kind)} · {a.city} · {words(a.status)}</p>
                <p>{a.plan.name} plan{a.plan.ends && ` · Paid until ${day(a.plan.ends)}`}{a.plan.grace_until && ` · Grace until ${day(a.plan.grace_until)}`}</p>
                <Stats items={Object.entries(a.counts).map(([name, total]) => [words(name), total])} />
              </section>
              <section>
                <h2>Verification</h2>
                {a.review ? (
                  <p>Submitted {time(a.review.submitted)} · Email {a.review.confirmed ? "confirmed" : "not confirmed"} · {a.review.decided ? "Decided " + time(a.review.decided) : "No decision"}{a.review.reason && ` · ${a.review.reason}`}</p>
                ) : <p>No verification was submitted.</p>}
                {a.review?.evidence && <p>Registry reference: {a.review.evidence}</p>}
                {a.history.length > 0 && <ul className="thread">{a.history.map((h, i) => <li key={i}>{words(h.action)} · {time(h.at)}</li>)}</ul>}
                {a.status === "pending" && a.review && can("businesses.verify") && (
                  <>
                    {a.review.confirmed && <button disabled={busy} onClick={() => act("verify", { id, version: a.review.version }, "Business verified")}>Verify business</button>}
                    <Form label="Return for correction" busy={busy} onSend={({ reason }) => act("reject", { id, version: a.review.version, reason }, "Returned for correction")}>
                      <Input name="reason" label="Reason for return" maxLength={300} required />
                    </Form>
                  </>
                )}
              </section>
              {next && can("accounts.suspend") && (
                <section>
                  <h2>{next[1]}</h2>
                  <p>{a.status === "verified" ? "The listings of a suspended business leave the marketplace." : "The listings of a restored business return to the marketplace."}</p>
                  {a.status === "verified" && <p>The owner sees the reason.</p>}
                  {me.role === "admin" && (
                    <Form label={next[1] + " now"} busy={busy} onSend={({ reason }) => act(next[0], { id, reason }, next[2])}>
                      {a.status === "verified" && <Input name="reason" label="Reason for the owner" maxLength={300} required />}
                    </Form>
                  )}
                  <Form label="Ask for approval" busy={busy} onSend={({ reason }) => act("approval_request", { kind: next[0] + "_business", target: id, reason }, "Approval requested. Another person must decide.")}>
                    <Input name="reason" label="Reason" maxLength={300} required />
                  </Form>
                </section>
              )}
              <section>
                <h2>Members</h2>
                <ul className="thread">{a.members.map((m) => <li key={m.id}>{m.email} · {words(m.role)}{m.disabled && " · Disabled"}
                  {can("support.write") && !m.disabled && <ResetAuthenticator member={m} busy={busy} act={act} />}</li>)}</ul>
              </section>
              {can("listings.moderate") && (
                <section>
                  <h2>Visible listings</h2>
                  {a.listings.length ? <ul className="thread">{a.listings.map((l) => (
                    <li key={l.id}>{l.title}
                      <details>
                        <summary>Hide {l.title}</summary>
                        <Form label="Hide listing" busy={busy} onSend={({ reason }) => act("moderate", { id: l.id, reason }, "Listing hidden")}>
                          <Input name="reason" label="Reason for the supplier" maxLength={300} required />
                        </Form>
                      </details>
                    </li>
                  ))}</ul> : <p>No visible listings.</p>}
                </section>
              )}
              <section>
                <h2>Recent activity</h2>
                {a.events.length ? <ul className="thread">{a.events.map((e) => <li key={e.id}>{words(e.action)}{e.target && ` #${e.target}`} · {time(e.at)}</li>)}</ul> : <p>No activity recorded.</p>}
              </section>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
