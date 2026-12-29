import { useState } from "react";
import { noFilter } from "../common.js";
import { Loaded, day, money, useCommand } from "../ui.jsx";
import { OrderTracker } from "./OrderTracker.jsx";
import { orderStatus } from "./labels.js";
import { Pager } from "./parts.jsx";
import "./procurement.css";
// Both sides use this. Opening an order replaces the list.
export function OrderList({ api, run, busy, move, first = null }) {
  const [view, show] = useState({ status: "", page: 0 }), state = useCommand(api, "order_list", view);
  const open = (order) => move("Orders", order ? { ...noFilter, order } : noFilter);
  if (first) return <OrderTracker key={first} id={first} api={api} run={run} busy={busy} move={move} close={() => open(null)} />;
  return (
    <section className="trade" aria-labelledby="order-list">
      <h2 id="order-list">Orders</h2>
      <div className="fields"><label>Order status<select value={view.status} onChange={(e) => show({ status: e.target.value, page: 0 })}><option value="">All</option>{Object.entries(orderStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>
      <Loaded state={state} empty={(d) => !d.orders.length && <p>{view.status ? "No orders with this status." : "No orders yet. An accepted quotation becomes an order."}</p>}>
        {(d) => <ul className="items">{d.orders.map((o) => <li key={o.id}>
          <div><strong>{o.title}</strong><small>Order {o.id} · {o.supplier_name} for {o.buyer_name} · {money(o.total)} · {day(o.created)}</small><small><span className="tag">{orderStatus[o.status]}</span>{o.cancel_by && o.status !== "cancelled" ? " Cancellation requested" : ""}</small></div>
          <button className="plain" aria-label={"Track order " + o.id} onClick={() => open(o.id)}>Track</button>
        </li>)}</ul>}
      </Loaded>
      <Pager page={view.page} more={state.data?.more} busy={state.loading} go={(page) => show({ ...view, page })} />
    </section>
  );
}
