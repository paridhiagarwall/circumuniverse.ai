import { Loaded, money, useCommand } from "../ui.jsx";
import { Form, Input } from "./parts.jsx";
import { Closures } from "./recovery.jsx";
import { identity, time, words } from "./text.js";
const summary = (a) =>
  [a.subject || (a.target && "#" + a.target), a.detail.email, a.detail.role && (a.kind === "invite_staff" ? "Role: " : "New role: ") + words(a.detail.role), a.detail.payment, a.detail.decision && (a.detail.decision === "kept" ? "Keep access" : "End access"), a.detail.identity && "Identity check: " + identity[a.detail.identity], a.detail.ticket && "Ticket " + a.detail.ticket].filter(Boolean).join(" · ");
export function Approvals({ me, api, run, busy }) {
  const state = useCommand(api, "approvals_list");
  const act = async (action, body, message) => {
    const ok = await run(action, body, null, message);
    state.reload();
    return ok;
  };
  return (
    <Loaded state={state}>
      {({ approvals, refunds }) => {
        const waiting = approvals.filter((a) => a.state === "pending"), past = approvals.filter((a) => a.state !== "pending");
        return (
          <>
            <h2>Waiting for a decision</h2>
            {!waiting.length && <p>No request is waiting.</p>}
            {waiting.map((a) => (
              <section key={a.id}>
                <h3>{words(a.kind)}</h3>
                {summary(a) && <p>{summary(a)}</p>}
                <p>Reason: {a.reason}</p>
                <p>Requested by {a.requester} · {time(a.created)} · Expires {time(a.expires)}</p>
                {a.mine ? <p>You sent this request. Another person must decide.</p> : (
                  <>
                    <button disabled={busy} onClick={() => act("approval_decide", { id: a.id, approve: true }, "Request approved")}>Approve</button>
                    <Form label="Reject" busy={busy} onSend={({ note }) => act("approval_decide", { id: a.id, approve: false, note }, "Request rejected")}>
                      <Input name="note" label="Reason for the rejection" maxLength={300} required />
                    </Form>
                  </>
                )}
              </section>
            ))}
            {me.permissions.includes("accounts.suspend") && <Closures api={api} busy={busy} act={act} />}
            {me.permissions.includes("billing.decide") && (
              <section>
                <h2>Open refunds</h2>
                <p>The payment provider already sent this money. A decision changes only the access of the business.</p>
                {!refunds.length && <p>No refund is waiting.</p>}
                {refunds.map((r) => (
                  <article key={r.payment}>
                    <h3>{r.name}</h3>
                    <p>{money(r.refundedminor / 100)} of {money(r.paidminor / 100)} refunded · {time(r.observed)}</p>
                    <Form label="Ask for approval" busy={busy} onSend={({ decision, reason }) => act("approval_request", { kind: "refund_decision", detail: { payment: r.payment, decision }, reason }, "Approval requested. Another person must decide.")}>
                      <Input name="decision" label="Access for the refunded period" options={[{ value: "kept", label: "Keep access" }, { value: "ended", label: "End access now" }]} />
                      <Input name="reason" label="Reason" maxLength={300} required />
                    </Form>
                  </article>
                ))}
              </section>
            )}
            <section>
              <h2>Earlier requests</h2>
              {past.length ? <ul className="thread">{past.map((a) => (
                <li key={a.id}>{words(a.state)} · {words(a.kind)}{summary(a) && ` · ${summary(a)}`} · Requested by {a.requester}{a.decider && ` · Decided by ${a.decider}, ${time(a.decided)}`}{a.note && ` · ${a.note}`}</li>
              ))}</ul> : <p>No earlier requests.</p>}
            </section>
          </>
        );
      }}
    </Loaded>
  );
}
