import { useState } from "react";
import { Loaded, day, useCommand } from "../ui.jsx";
import { Comparison } from "./Comparison.jsx";
import { RequestForm } from "./RequestForm.jsx";
import { orderStatus, plural, reasonText, requestStatus, stars } from "./labels.js";
import { Ask, Heading, Revisions, Specification, Suspended } from "./parts.jsx";
function Matches({ id, api, run, busy, invited, reload }) {
  const state = useCommand(api, "rfq_matches", { id });
  const invite = async (m) => { if (await run("rfq_invite", { id, suppliers: [m.supplier] }, null, m.name + " is invited")) { state.reload(); reload(); } };
  return (
    <section aria-labelledby="matches-title">
      <h2 id="matches-title">Suggested suppliers</h2>
      <p>Suggestions use published products, quantity, city and verified ratings. {10 - invited} of 10 invitations left.</p>
      <Loaded state={state} empty={(d) => !d.matches.length && <p>No verified supplier matches yet. A category and clear product words help.</p>}>
        {(d) => <ul className="items">{d.matches.map((m) => <li key={m.supplier}>
          <div><strong>{m.name}</strong>, {m.city}<small>{m.title} · {stars(m)}</small><small>{m.reasons.map((r) => reasonText[r]).join(" · ")}</small></div>
          <button className="plain" disabled={busy || m.invited || invited >= 10} aria-label={(m.invited ? "Invited: " : "Invite ") + m.name} onClick={() => invite(m)}>{m.invited ? "Invited" : "Invite"}</button>
        </li>)}</ul>}
      </Loaded>
    </section>
  );
}
export function RequestDetail({ id, api, run, busy, close, openOrder, copy }) {
  const state = useCommand(api, "rfq_detail", { id }), [editing, edit] = useState(false);
  return (
    <Loaded state={state}>
      {({ request, quotes, revisions, history, invites, order }) => editing ? (
        <RequestForm api={api} run={run} busy={busy} request={{ ...request, quoted: quotes.length > 0 }} close={() => edit(false)} done={() => { edit(false); state.reload(); }} />
      ) : <>
        <section aria-labelledby="request-title">
          <Heading id="request-title">{request.title}</Heading>
          <p><span className="tag">{requestStatus[request.status]}</span> Request {request.id} · Revision {request.revision} · Closes {day(request.expires)}{request.private && " · Private offer from your inquiry"}</p>
          {request.reason && <p>Cancelled: {request.reason}</p>}
          <Specification of={request} />
          <div className="actions">
            {order && <button className="primary" onClick={() => openOrder(order.id)}>Track order {order.id}: {orderStatus[order.status]}</button>}
            {request.status === "open" && <button className="plain" onClick={() => edit(true)}>Edit request</button>}
            {request.status === "open" && <Ask label="Cancel request" field="Reason for the suppliers" send="Cancel this request" busy={busy} submit={async (reason) => { const ok = await run("rfq_cancel", { id, reason }, null, "Request cancelled"); state.reload(); return ok; }} />}
            {request.status !== "open" && <button className="plain" onClick={() => copy(request)}>Post again</button>}
            <button className="plain" onClick={close}>Back</button>
          </div>
        </section>
        <section aria-labelledby="quotes-title">
          <h2 id="quotes-title">{plural(quotes.length, "quotation")}</h2>
          {quotes.length ? <Comparison request={request} quotes={quotes} history={history} run={run} busy={busy} reload={state.reload} /> : <p>{request.status === "open" ? "No quotations yet. You get a notice when one arrives." : "This request closed without a quotation."}</p>}
        </section>
        {invites.length > 0 && <section aria-labelledby="invites-title">
          <h2 id="invites-title">Invited suppliers</h2>
          <ul className="items">{invites.map((i) => <li key={i.supplier}><div><strong>{i.name || "Not available"}</strong><Suspended of={i} /><small>{i.declined ? "Will not quote" + (i.reason ? ": " + i.reason : "") : quotes.some((q) => q.supplier === i.supplier) ? "Sent a quotation" : "No answer yet"}</small></div></li>)}</ul>
        </section>}
        {request.status === "open" && !request.private && <Matches id={id} api={api} run={run} busy={busy} invited={invites.length} reload={state.reload} />}
        {revisions.length > 0 && <section aria-labelledby="revisions-title"><h2 id="revisions-title">Earlier versions of this request</h2><Revisions list={revisions} /></section>}
      </>}
    </Loaded>
  );
}
