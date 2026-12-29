import { day, money } from "../ui.jsx";
import { days, number, quoteStatus, stars } from "./labels.js";
import { Ask, Suspended } from "./parts.jsx";
// The table scrolls inside its own container. The page never does.
export function Comparison({ request, quotes, history, run, busy, reload }) {
  const act = async (action, body, message) => { const ok = await run(action, body, null, message); reload(); return ok; };
  const waits = (q) => q.request_revision < request.revision;
  const state = (q) => {
    if (q.status !== "active") return quoteStatus[q.status] + (q.reason ? ": " + q.reason : "");
    return waits(q) ? "Waiting for the supplier to confirm your changed request" : q.expired ? "Expired" : "Open";
  };
  const lowest = Math.min(...quotes.filter((q) => q.status === "active" && !q.expired).map((q) => q.total));
  const rows = [
    ["Status", state],
    ["Total with freight", (q) => <>{money(q.total)}{q.status === "active" && !q.expired && q.total === lowest && quotes.length > 1 && <small>Lowest open total</small>}</>],
    ["Freight in total", (q) => money(q.freight)],
    ["Unit price with freight", (q) => "₹" + (q.total / request.qty).toLocaleString("en-IN", { maximumFractionDigits: 2 })],
    ["Lead time", (q) => days(q.lead_days)],
    ["Minimum order", (q) => (q.minimum ? number(q.minimum) : "Not stated")],
    ["Terms", (q) => q.terms],
    ["Note", (q) => q.note || "None"],
    ["Verified rating", stars],
    ["Valid until", (q) => day(q.expires)],
    ["Earlier versions", (q) => {
      const old = history.filter((h) => h.quote === q.id);
      return old.length ? <ul>{old.map((h) => <li key={h.revision}>Version {h.revision}: {money(h.total)}, {h.terms}</li>)}</ul> : "None";
    }],
  ];
  return (
    <div className="scroll" role="region" aria-label="Quotation comparison" tabIndex={0}>
      <table>
        <thead><tr><th scope="col">Detail</th>{quotes.map((q) => <th scope="col" key={q.id}>{q.name}<Suspended of={q} /><small>{q.city}</small></th>)}</tr></thead>
        <tbody>
          {rows.map(([label, show]) => <tr key={label}><th scope="row">{label}</th>{quotes.map((q) => <td key={q.id}>{show(q)}</td>)}</tr>)}
          <tr><th scope="row">Next step</th>{quotes.map((q) => <td key={q.id}><div className="actions">
            {request.status === "open" && q.status === "active" && <>
              {!q.expired && !waits(q) && !q.suspended && <button className="primary" disabled={busy} aria-label={"Accept quotation from " + q.name}
                onClick={() => window.confirm(`Accept ${q.name} for ${money(q.total)}? This places the order and closes the other quotations.`) && act("accept", { id: q.id, revision: q.revision }, "Order placed")}>Accept</button>}
              <Ask label="Reject" about={q.name} field="Reason for the supplier" send="Reject quotation" maxLength={250} busy={busy} submit={(reason) => act("quote_reject", { id: q.id, revision: q.revision, reason }, "Quotation rejected")} />
            </>}
            {!q.suspended && <Ask label="Message" about={q.name} field="Your message" send="Send message" maxLength={1000} busy={busy} submit={(body) => act("thread_start", { request: request.id, supplier: q.supplier, body }, "Message sent. The conversation is in your Inbox.")} />}
          </div></td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}
