import { useState } from "react";
import { day, Loaded, money, useCommand } from "../ui.jsx";
import { Select } from "./parts.jsx";
const share = (part, whole) => (whole ? ` (${Math.round((100 * part) / whole)}%)` : "");
function Metric({ title, definition, values, empty }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {empty ? <p><strong>Nothing measured in this period.</strong></p> : <dl className="stats">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      <p className="definition">{definition}</p>
    </section>
  );
}
export function Analytics({ api }) {
  const [days, setDays] = useState(30), state = useCommand(api, "analytics", { days }), period = `the last ${days} days`;
  return (
    <>
      <div className="bar"><h2>Analytics</h2><div><Select label="Period" value={days} onChange={(v) => setDays(Number(v))} options={[7, 30, 90].map((value) => ({ value, label: value + " days" }))} /></div></div>
      <Loaded state={state}>
        {(a) => (
          <>
            <p>Days follow India time (Asia/Kolkata). Today is {day(a.today)}. Staff accounts are not counted.</p>
            <Metric title="From registration to first use" empty={!a.funnel.registered}
              values={[["Registered", a.funnel.registered], ["Verified", a.funnel.verified + share(a.funnel.verified, a.funnel.registered)], ["Activated", a.funnel.activated + share(a.funnel.activated, a.funnel.registered)]]}
              definition={`Businesses that registered in ${period}. Activated means verified, and a supplier has a listing or a buyer sent an inquiry or request. Percentages are shares of registered businesses.`} />
            <Metric title="Active people" empty={!a.active.month} values={[["Today", a.active.day], ["Last 7 days", a.active.week], ["Last 30 days", a.active.month]]}
              definition="Different people with at least one recorded action or page view. Refused actions do not count." />
            <section aria-label="Weekly retention">
              <h3>Weekly retention</h3>
              {!a.cohorts.length ? <p><strong>No new businesses in the last eight weeks.</strong></p> : (
                <div className="scroll" role="region" aria-label="Retention table" tabIndex={0}>
                  <table>
                    <thead><tr><th scope="col">Joined in week of</th><th scope="col">Businesses</th>{Array.from({ length: Math.max(...a.cohorts.map((c) => c.kept.length)) }, (_, n) => <th scope="col" key={n}>Week {n}</th>)}</tr></thead>
                    <tbody>{a.cohorts.map((c) => <tr key={c.week}><th scope="row">{day(c.week)}</th><td>{c.size}</td>{c.kept.map((n, k) => <td key={k}>{n}{share(n, c.size)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
              <p className="definition">Businesses grouped by signup week, Monday to Sunday. Each cell counts those with an action in that later week. The newest week is not complete.</p>
            </section>
            <Metric title="Requests for quotation" empty={!a.rfq.requests} values={[["Requests", a.rfq.requests], ["With a quotation", a.rfq.quoted + share(a.rfq.quoted, a.rfq.requests)], ["Ordered", a.rfq.ordered + share(a.rfq.ordered, a.rfq.requests)]]}
              definition={`Requests published in ${period}. Newer requests still have time to receive quotations.`} />
            <Metric title="Supplier response time" empty={!a.response.inquiries}
              values={[["Median hours", a.response.median_hours ?? "No reply yet"], ["Inquiries", a.response.inquiries], ["Answered", a.response.answered + share(a.response.answered, a.response.inquiries)]]}
              definition={`Time from an inquiry in ${period} to the first supplier message or pipeline move. The median covers answered inquiries only.`} />
            <Metric title="Order value recorded" empty={!a.orders.count} values={[["Orders", a.orders.count], ["Recorded value", money(a.orders.value)]]}
              definition={`Total of accepted quotations in ${period}. Businesses pay each other directly. This is not money collected.`} />
            <Metric title="Contracted monthly recurring revenue" empty={!a.mrr.subscriptions} values={[["Paid subscriptions", a.mrr.subscriptions], ["Contracted per month", money(a.mrr.value)], ["Without a list price", a.mrr.unpriced]]}
              definition="List price of plans that are paid or in grace right now. Annual plans count as one twelfth. Trials are left out. This is not money received." />
            <Metric title="Churned subscriptions" values={[["Churned", a.churned]]}
              definition={`Businesses without a paid plan now, whose plan ended or was cancelled in ${period}.`} />
          </>
        )}
      </Loaded>
    </>
  );
}
