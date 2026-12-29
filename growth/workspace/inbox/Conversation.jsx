import { useEffect, useRef, useState } from "react";
import { noFilter } from "../common.js";
import { OrderTracker } from "../procurement/OrderTracker.jsx";
import { QuoteForm } from "../procurement/QuoteForm.jsx";
import { SupplierRequest } from "../procurement/SupplierRequest.jsx";
import { moment, orderStatus, quoteStatus } from "../procurement/labels.js";
import { Heading, Suspended } from "../procurement/parts.jsx";
import { Loaded, money, useCommand } from "../ui.jsx";
import { Composer } from "./Composer.jsx";
import { usePolling } from "./usePolling.js";
const size = (n) => (n < 1024 ? n + " B" : Math.round(n / 1024) + " KB");
// Quotations and orders of this conversation. A supplier can answer an inquiry with an offer here.
function Linked({ thread, open }) {
  const seller = thread.side === "supplier";
  return <>
    {thread.quotations.length > 0 && <ul className="items" aria-label="Quotations and orders">{thread.quotations.map((q) => <li key={q.id}>
      <div>Quotation {q.id}: {money(q.total)} <span className="tag">{q.order ? "Order " + orderStatus[q.order_status] : quoteStatus[q.status]}</span></div>
      <span className="actions">
        {q.order && <button className="plain" onClick={() => open({ order: q.order })}>Open order {q.order}</button>}
        {seller && !q.order && <button className="plain" onClick={() => open({ request: q.request })}>Open quotation {q.id}</button>}
      </span>
    </li>)}</ul>}
    {seller && thread.lead && !thread.suspended && !thread.quotations.some((q) => q.status === "active") && <button className="plain" onClick={() => open({ offer: true })}>Send a quotation</button>}
  </>;
}
export function Conversation({ id, api, run, busy, move, close, changed }) {
  const state = useCommand(api, "thread", { id }), [older, setOlder] = useState({ list: [], more: null }), [panel, open] = useState(null), [error, fail] = useState(""), log = useRef(null);
  const thread = state.data, last = thread?.messages.at(-1)?.id ?? 0;
  usePolling(state.reload);
  const seen = useRef(changed);
  useEffect(() => { seen.current = changed; });
  useEffect(() => {
    if (!last) return;
    log.current?.scrollTo(0, log.current.scrollHeight);
    // A failed mark only leaves the unread number as it was.
    api("thread_read", { id, last }).then(() => seen.current(), () => {});
    // api is recreated on each render but always calls the same endpoint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, last]);
  async function earlier(before) {
    fail("");
    try {
      const page = await api("thread", { id, before });
      setOlder((o) => ({ list: [...page.messages, ...o.list], more: page.more }));
    } catch (e) {
      fail(e.message);
    }
  }
  const back = () => { open(null); state.reload(); };
  const kit = { api, run, busy };
  if (panel?.order) return <div className="pane"><OrderTracker {...kit} id={panel.order} close={back} /></div>;
  if (panel?.request) return <div className="pane"><SupplierRequest {...kit} id={panel.request} close={back} openOrder={(order) => open({ order })} /></div>;
  return (
    <section className="pane" aria-labelledby="thread-title">
      <button className="plain narrow" onClick={close}>Back to conversations</button>
      <Loaded state={thread ? { ...state, error: "" } : state}>
        {(t) => {
          const fresh = new Set(t.messages.map((m) => m.id)), messages = [...older.list.filter((m) => !fresh.has(m.id)), ...t.messages], more = older.more ?? t.more;
          return <>
            <Heading id="thread-title">{t.title}</Heading>
            <p>{t.name}<Suspended of={t} />{t.email && " · " + t.email}{t.request ? " · Request " + t.request : " · Inquiry"}</p>
            {panel?.offer ? <>
              <h3>Quotation for {t.name}</h3>
              <p>Only {t.name} can see this offer.</p>
              <QuoteForm inquiry={t.lead} title={t.title} run={run} busy={busy} done={back} />
              <button className="plain" onClick={() => open(null)}>Close the form</button>
            </> : <Linked thread={t} open={open} />}
            {t.side === "buyer" && t.quotations.some((q) => q.status === "active") && <button className="plain" onClick={() => move("Requests", { ...noFilter, request: t.request || t.quotations[0].request })}>Compare quotations</button>}
            {more && <button className="plain" onClick={() => earlier(messages[0].id)}>Show earlier messages</button>}
            {error && <p role="alert">{error}</p>}
            {state.error && <p role="alert">Could not refresh: {state.error}</p>}
            {/* A scrolling region must be reachable with the keyboard. */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <div ref={log} role="log" aria-label="Messages" tabIndex={0} className="log-box">
              <ol className="log">
                {!more && t.note && <li className={t.side === "buyer" ? "mine" : undefined}><strong>{t.side === "buyer" ? "You" : t.name}</strong><p>{t.note}</p><small>First inquiry</small></li>}
                {messages.map((m) => <li key={m.id} className={m.mine ? "mine" : undefined}>
                  <strong>{m.mine ? "You" : t.name}</strong><p>{m.body}</p>
                  {m.files.map((f) => <a key={f.id} href={"/files/" + f.id} download={f.name}>{f.name} ({size(f.size)})</a>)}
                  <small>{moment(m.created)}</small>
                </li>)}
                {!messages.length && !t.note && <li>No messages yet. Write the first one.</li>}
              </ol>
            </div>
            {t.suspended ? <p>This business is suspended. You can read this conversation, but you cannot send messages.</p> : <Composer key={id} api={api} thread={id} sent={state.reload} />}
          </>;
        }}
      </Loaded>
    </section>
  );
}
