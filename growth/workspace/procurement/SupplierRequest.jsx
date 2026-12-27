import { useState } from "react";
import { noFilter } from "../common.js";
import { Loaded, day, money, useCommand } from "../ui.jsx";
import { QuoteForm } from "./QuoteForm.jsx";
import { orderStatus, quoteStatus, reasonText, requestStatus } from "./labels.js";
import { Ask, Heading, Pager, Revisions, Specification, Suspended } from "./parts.jsx";
import "./procurement.css";
// The supplier's view of one request: its text, the own quotation and every step that is open.
export function SupplierRequest({ id, api, run, busy, close, openOrder, changed }) {
  const state = useCommand(api, "rfq_detail", { id });
  const act = async (action, body, message) => { const ok = await run(action, { request: id, ...body }, null, message); state.reload(); changed?.(); return ok; };
  return (
    <section className="trade" aria-labelledby={"offer-" + id}>
      <Loaded state={state}>
        {({ request, quotes: [quote], revisions, order, declined, invites }) => {
          const open = request.status === "open", waits = open && quote?.status === "active" && quote.request_revision < request.revision;
          const done = () => { state.reload(); changed?.(); }, form = { request, run, busy, done };
          return <>
            <Heading id={"offer-" + id}>{request.title}</Heading>
            <p><span className="tag">{requestStatus[request.status]}</span> {request.name}<Suspended of={request} /> · Revision {request.revision} · Closes {day(request.expires)}{invites.length > 0 && " · You are invited"}{request.private && " · Private offer"}</p>
            <Specification of={request} />
            <Revisions list={revisions} />
            {quote && <>
              <h3>Your quotation: {quoteStatus[quote.status]}</h3>
              <p>{money(quote.total)} with freight · {quote.terms} · Version {quote.revision} · Valid until {day(quote.expires)}</p>
              {quote.reason && <p>Reason: {quote.reason}</p>}
              {open && quote.final && <p>You used the one revision that is allowed after a rejection.</p>}
              {waits && <div role="status"><p>The buyer changed the request after your quotation. Confirm that your offer still applies, or revise it.</p>
                {!quote.expired && <button disabled={busy} onClick={() => act("quote_confirm", { version: request.version, request_revision: request.revision }, "Quotation confirmed")}>Confirm my quotation</button>}</div>}
            </>}
            {open && !quote && <><h3>Your quotation</h3>{declined && <p>You declined this request. You can still quote.</p>}<QuoteForm {...form} /></>}
            {open && quote && !quote.final && <details open={quote.status !== "active"}><summary>Revise quotation</summary><QuoteForm key={quote.revision} {...form} quote={quote} /></details>}
            <div className="actions">
              {order && quote?.status === "accepted" && openOrder && <button className="primary" onClick={() => openOrder(order.id)}>Open order {order.id}: {orderStatus[order.status]}</button>}
              {open && quote?.status === "active" && <Ask label="Withdraw quotation" field="Reason (optional)" send="Withdraw" optional maxLength={250} busy={busy} submit={(reason) => act("quote_withdraw", { reason }, "Quotation withdrawn")} />}
              {open && !quote && !declined && <Ask label="Do not quote" field="Reason (optional)" send="Decline request" optional busy={busy} submit={(reason) => act("quote_decline", { reason }, "Request declined")} />}
              {(open || quote) && <Ask label="Ask the buyer" field="Your message" send="Send message" maxLength={1000} busy={busy} submit={(body) => act("thread_start", { body }, "Message sent. The conversation is in your Inbox.")} />}
              {close && <button className="plain" onClick={close}>Back</button>}
            </div>
          </>;
        }}
      </Loaded>
    </section>
  );
}
// The supplier's list of requests that still wait for a quotation.
function OpenRequests({ api, open }) {
  const [view, show] = useState({ matching: true, page: 0 }), state = useCommand(api, "rfq_open", view);
  return (
    <section className="trade" aria-labelledby="open-requests">
      <h2 id="open-requests">Requests to quote</h2>
      <div className="actions" role="group" aria-label="Which requests">
        <button className="plain" aria-pressed={view.matching} onClick={() => show({ matching: true, page: 0 })}>For my products</button>
        <button className="plain" aria-pressed={!view.matching} onClick={() => show({ matching: false, page: 0 })}>All open requests</button>
      </div>
      <Loaded state={state} empty={(d) => !d.requests.length && <p>{view.matching ? "No open request matches your published products." : "No open request waits for your quotation."}</p>}>
        {(d) => <ul className="items">{d.requests.map((r) => <li key={r.id}>
          <div><strong>{r.title}</strong><small>{r.name} · {r.qty.toLocaleString("en-IN")} {r.qty === 1 ? "unit" : "units"}{r.city ? " · " + r.city : ""} · Closes {day(r.expires)}</small>
            {(r.invited || r.reasons) && <small>{[r.invited && "You are invited", ...(r.reasons ?? []).map((x) => reasonText[x]), r.product && "Your product: " + r.product].filter(Boolean).join(" · ")}</small>}</div>
          <button className="plain" aria-label={"Open " + r.title} onClick={() => open(r.id)}>Open</button>
        </li>)}</ul>}
      </Loaded>
      <Pager page={view.page} more={state.data?.more} busy={state.loading} go={(page) => show({ ...view, page })} />
    </section>
  );
}
// Every quotation of this supplier, the newest first.
function OwnQuotations({ api, open }) {
  const [page, go] = useState(0), state = useCommand(api, "quote_list", { page });
  return (
    <section aria-labelledby="own-quotations">
      <h2 id="own-quotations">Your quotations</h2>
      <Loaded state={state} empty={(d) => !d.quotes.length && <p>No quotations yet. Open a request above and send your price.</p>}>
        {(d) => <ul className="items">{d.quotes.map((q) => <li key={q.id}>
          <div><strong>{q.title}</strong><small>{q.name} · {money(q.total)} · Version {q.revision} · Valid until {day(q.expires)}</small>
            <small><span className="tag">{quoteStatus[q.status]}</span>{q.waiting && " Confirm it, because the buyer changed the request."}</small></div>
          <button className="plain" aria-label={"Open your quotation for " + q.title} onClick={() => open(q.request)}>Open</button>
        </li>)}</ul>}
      </Loaded>
      <Pager page={page} more={state.data?.more} busy={state.loading} go={go} />
    </section>
  );
}
// The Requests page of a supplier.
export function SupplierRequests({ api, run, busy, move, first }) {
  const open = (request) => move("Requests", request ? { ...noFilter, request } : noFilter), kit = { api, run, busy, openOrder: (order) => move("Orders", { ...noFilter, order }) };
  if (first) return <SupplierRequest key={first} {...kit} id={first} close={() => open(null)} />;
  return <div className="trade"><OpenRequests api={api} open={open} /><OwnQuotations api={api} open={open} /></div>;
}
