import { useState } from "react";
import { noFilter } from "../common.js";
import { Loaded, day, money, useCommand } from "../ui.jsx";
import { RequestDetail } from "./RequestDetail.jsx";
import { RequestForm } from "./RequestForm.jsx";
import { number, orderStatus, plural, requestStatus } from "./labels.js";
import { Pager } from "./parts.jsx";
import "./procurement.css";
function RequestList({ api, open }) {
  const [view, show] = useState({ status: "open", page: 0 }), state = useCommand(api, "rfq_list", view), counts = state.data?.counts ?? {};
  return (
    <section aria-labelledby="requests-title">
      <h2 id="requests-title">Your requests</h2>
      <div className="actions" role="group" aria-label="Request status">
        {Object.entries(requestStatus).map(([key, label]) => <button key={key} className="plain" aria-pressed={view.status === key} onClick={() => show({ status: key, page: 0 })}>{label} ({counts[key] ?? 0})</button>)}
      </div>
      <Loaded state={state} empty={(d) => !d.requests.length && <p>{view.status === "open" ? "No open requests. Choose New request, and verified suppliers can quote." : "Nothing here yet."}</p>}>
        {(d) => <ul className="items">{d.requests.map((r) => <li key={r.id}>
          <div><strong>{r.title}</strong><small>{number(r.qty)} {r.qty === 1 ? "unit" : "units"}{r.city ? " · " + r.city : ""} · {r.status === "open" ? "Closes" : "Closing date"} {day(r.expires)}</small>
            <small>{plural(r.quotes, "quotation")}{r.waiting > 0 && `, ${r.waiting} waiting for the supplier to confirm`}{r.order_status && " · Order " + orderStatus[r.order_status].toLowerCase()}</small></div>
          <button className="plain" aria-label={"Open " + r.title} onClick={() => open(r.id)}>Open</button>
        </li>)}</ul>}
      </Loaded>
      <Pager page={view.page} more={state.data?.more} busy={state.loading} go={(page) => show({ ...view, page })} />
    </section>
  );
}
function Viewed({ api, ask }) {
  const state = useCommand(api, "viewed_products");
  return (
    <section aria-labelledby="viewed-title">
      <h2 id="viewed-title">Recently viewed products</h2>
      <Loaded state={state} empty={(d) => !d.products.length && <p>Products that you open appear here. The list keeps the last 20.</p>}>
        {(d) => <ul className="items">{d.products.map((p) => <li key={p.id}>
          <div><strong>{p.title}</strong><small>{p.name}, {p.city} · {money(p.price)} · Minimum {number(p.minimum)}</small></div>
          <button className="plain" aria-label={"Request a quotation for " + p.title} onClick={() => ask(p)}>Request quotation</button>
        </li>)}</ul>}
      </Loaded>
    </section>
  );
}
const tabs = { requests: "Requests", viewed: "Recently viewed" };
// The address holds the open request, so Refresh and Back work. A form lies over the list.
export function Procurement({ api, run, busy, move, data, first }) {
  const [at, set] = useState({ tab: "requests" }), [shown, follow] = useState(first), kit = { api, run, busy };
  if (first !== shown) {
    follow(first);
    if (first) set({ tab: "requests" });
  }
  const go = (next) => {
    if (first) move("Requests");
    set(next);
  };
  let view;
  if (at.form) view = <RequestForm key={at.key} {...kit} {...at.form} saved={data.saved} close={() => go({ tab: at.tab })} done={() => go({ tab: "requests" })} />;
  else if (first) view = <RequestDetail key={first} {...kit} id={first} close={() => go({ tab: "requests" })} openOrder={(order) => move("Orders", { ...noFilter, order })} copy={(start) => go({ tab: "requests", form: { start }, key: "copy" + start.id })} />;
  else if (at.tab === "viewed") view = <Viewed api={api} ask={(product) => go({ tab: "viewed", form: { product }, key: "product" + product.id })} />;
  else view = <RequestList api={api} open={(request) => move("Requests", { ...noFilter, request })} />;
  return (
    <div className="trade">
      <div className="actions">
        <button className="primary" onClick={() => go({ tab: "requests", form: {}, key: "new" })}>New request</button>
        <div className="actions" role="group" aria-label="Requests section">
          {Object.entries(tabs).map(([key, label]) => <button key={key} className="plain" aria-pressed={at.tab === key} onClick={() => go({ tab: key, key: Date.now() })}>{label}</button>)}
        </div>
      </div>
      {view}
    </div>
  );
}
