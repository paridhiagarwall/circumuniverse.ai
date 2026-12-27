import { useState } from "react";
import { Loaded, day, money, useCommand } from "../ui.jsx";
import { OrderList } from "./OrderList.jsx";
import { RequestDetail } from "./RequestDetail.jsx";
import { RequestForm } from "./RequestForm.jsx";
import { number, plural, requestStatus } from "./labels.js";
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
          <div><strong>{r.title}</strong><small>{number(r.qty)} units{r.city ? " · " + r.city : ""} · {r.status === "open" ? "Closes" : "Closing date"} {day(r.expires)}</small>
            <small>{plural(r.quotes, "quotation")}{r.waiting > 0 && `, ${r.waiting} waiting for the supplier to confirm`}</small></div>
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
const tabs = { requests: "Requests", orders: "Orders", viewed: "Recently viewed" };
export function Procurement({ api, run, busy, move, data }) {
  const [at, go] = useState({ tab: "requests" }), kit = { api, run, busy };
  let view;
  if (at.form) view = <RequestForm key={at.key} {...kit} {...at.form} saved={data.saved} close={() => go({ tab: at.tab })} done={() => go({ tab: "requests" })} />;
  else if (at.request) view = <RequestDetail {...kit} id={at.request} close={() => go({ tab: "requests" })} openOrder={(order) => go({ tab: "orders", order })} copy={(start) => go({ tab: "requests", form: { start }, key: "copy" + start.id })} />;
  else if (at.tab === "orders") view = <OrderList key={at.order ?? "all"} {...kit} move={move} first={at.order} />;
  else if (at.tab === "viewed") view = <Viewed api={api} ask={(product) => go({ tab: "viewed", form: { product }, key: "product" + product.id })} />;
  else view = <RequestList api={api} open={(request) => go({ tab: "requests", request })} />;
  return (
    <div className="trade">
      <div className="actions">
        <button className="primary" onClick={() => go({ tab: "requests", form: {}, key: "new" })}>New request</button>
        <div className="actions" role="group" aria-label="Procurement section">
          {Object.entries(tabs).map(([key, label]) => <button key={key} className="plain" aria-pressed={at.tab === key} onClick={() => go({ tab: key, key: Date.now() })}>{label}</button>)}
        </div>
      </div>
      {view}
    </div>
  );
}
