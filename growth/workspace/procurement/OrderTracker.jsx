import { noFilter } from "../common.js";
import { Loaded, day, money, useCommand } from "../ui.jsx";
import { days, moment, noMoney, orderAction, orderStatus } from "./labels.js";
import { Ask, Facts, Heading, Specification, Suspended } from "./parts.jsx";
import "./procurement.css";
const path = ["placed", "confirmed", "dispatched", "delivered", "closed"];
const stepsFor = {
  supplier: { placed: ["order_confirm", "Confirm order", "Order confirmed"], confirmed: ["order_dispatch", "Mark as dispatched", "Order marked as dispatched"] },
  buyer: { dispatched: ["order_deliver", "Confirm delivery", "Delivery confirmed"], delivered: ["order_close", "Close order", "Order closed"] },
};
function Rating({ order, rating, act, busy }) {
  if (rating) return <><h3>Rating</h3><p>{rating.stars} of 5{rating.comment ? ": " + rating.comment : ""}</p></>;
  if (order.side !== "buyer" || !["delivered", "closed"].includes(order.status)) return null;
  return <><h3>Rate the supplier</h3><form className="fields" onSubmit={(e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    act("rate", { stars: Number(form.get("stars")), comment: form.get("comment") }, "Rating saved");
  }}>
    <label>Stars<select name="stars" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></label>
    <label className="whole">Comment (optional). The supplier can read it.<textarea name="comment" maxLength={500} /></label>
    <button className="primary" disabled={busy}>Save rating</button>
  </form></>;
}
// Works for both sides. The server decides which side the reader is on.
export function OrderTracker({ id, api, run, busy, move, close, changed }) {
  const state = useCommand(api, "order_detail", { id });
  const act = async (action, body, message) => { const ok = await run(action, { id, ...body }, null, message); state.reload(); changed?.(); return ok; };
  return (
    <section className="trade" aria-labelledby={"order-" + id}>
      <Heading id={"order-" + id}>Order {id}</Heading>
      <Loaded state={state}>
        {({ order, terms, history, other, thread, rating }) => {
          const step = stepsFor[order.side][order.status], asked = order.cancel_by && order.status !== "cancelled";
          const partner = order.side === "buyer" ? terms.supplier_name : terms.buyer_name, at = path.indexOf(order.status);
          return <>
            <p>{terms.title}<br />{order.side === "buyer" ? "Supplier" : "Buyer"}: <strong>{partner}</strong><Suspended of={other} /></p>
            {order.status === "cancelled" ? <p role="status">Cancelled: {order.cancel_reason}</p> :
              <ol className="steps" aria-label="Order progress">{path.map((s, i) => <li key={s} data-done={i <= at} aria-current={i === at ? "step" : undefined}>{orderStatus[s]}<small>{i < at ? "Done" : i === at ? "Now" : "Later"}</small></li>)}</ol>}
            {asked && <div role="status">
              <p>{order.cancel_mine ? `You asked to cancel: ${order.cancel_reason}. ${partner} must agree.` : `${partner} asks to cancel: ${order.cancel_reason}`}</p>
              <div className="actions">
                {!order.cancel_mine && <button disabled={busy} onClick={() => act("order_cancel_answer", { agree: true }, "Order cancelled")}>Agree to cancel</button>}
                <button disabled={busy} onClick={() => act("order_cancel_answer", { agree: false }, "The order continues")}>{order.cancel_mine ? "Withdraw the request" : "Do not agree"}</button>
              </div>
            </div>}
            <div className="actions">
              {step && !asked && <button className="primary" disabled={busy} onClick={() => act(step[0], {}, step[2])}>{step[1]}</button>}
              {thread && move && <button className="plain" onClick={() => move("Inbox", { ...noFilter, thread })}>Open conversation</button>}
              {["placed", "confirmed"].includes(order.status) && !asked && <Ask label="Cancel order" field="Why do you cancel?" send="Send cancellation" busy={busy} hint={order.status === "confirmed" ? partner + " must agree, because the order is confirmed." : undefined} submit={(reason) => act("order_cancel", { reason }, order.status === "confirmed" ? "Cancellation requested" : "Order cancelled")} />}
              {!["closed", "cancelled"].includes(order.status) && <Ask label="Report a problem" field="What is wrong?" send="Send report" busy={busy} maxLength={1000} submit={(note) => act("order_problem", { note }, "Problem reported to " + partner)} />}
            </div>
            <p>{noMoney}</p>
            <Rating order={order} rating={rating} act={act} busy={busy} />
            <h3>Accepted terms</h3>
            <p>Recorded on {day(terms.recorded)}. Nobody can change this record.</p>
            <Facts list={[["Buyer", terms.buyer_name], ["Supplier", terms.supplier_name], ["Total with freight", money(terms.total)], ["Freight in total", money(terms.freight)], ["Terms", terms.terms], ["Lead time", days(terms.lead_days)], ["Quotation version", terms.revision], ["Supplier note", terms.note]]} />
            <Specification of={terms} />
            <h3>History</h3>
            <ol className="items" aria-label="Order history">{history.map((h, i) => <li key={i}><div><strong>{orderAction[h.action]}</strong>{h.note && <p>{h.note}</p>}<small>{h.name}{h.person ? ` (${h.person})` : ""} · {moment(h.at)}</small></div></li>)}</ol>
          </>;
        }}
      </Loaded>
      <div className="actions"><button className="plain" onClick={close}>Back</button></div>
    </section>
  );
}
