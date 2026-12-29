import { useEffect, useRef, useState } from "react";
import { Loaded, day, money, useCommand } from "./ui.jsx";
import "./advertising.css";
const states = {
  requested: "Waiting for a proposal", review: "Waiting for a second staff check", proposed: "Waiting for your approval",
  approved: "Approved, not started", active: "Running", ended: "Ended, final spend not recorded yet", completed: "Completed", cancelled: "Cancelled",
};
const kinds = { budget: "Approved budget", fee: "Management fee", spend: "Spend", refund: "Refund", adjustment: "Adjustment" };
const label = (status, staff) => (status === "proposed" && staff ? "Waiting for the customer" : states[status]);
// Reads a form into a command body. Number inputs become numbers and empty inputs are left out.
const values = (form) => Object.fromEntries([...form.elements].filter((e) => e.name && e.value !== "").map((e) => [e.name, e.type === "number" ? Number(e.value) : e.value]));
const Money = (props) => <input type="number" step={1} min={1} max={2147483647} inputMode="numeric" required {...props} />;

const inquiries = (n) => n + (n === 1 ? " inquiry" : " inquiries");
function Request({ listings, channels, send, busy }) {
  const [channel, choose] = useState("marketplace");
  const picked = channels.find((c) => c.code === channel);
  if (!listings.length) return <p>Publish a listing first. A campaign needs one.</p>;
  return (
    <form onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; if (await send("campaign", values(form), "Campaign requested")) form.reset(); }}>
      <div className="fields">
        <label>Listing<select name="listing">{listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        <label>Channel<select name="channel" value={channel} onChange={(e) => choose(e.target.value)}>{channels.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        <label>Objective<input name="objective" required maxLength={300} /></label>
        <label>Audience<input name="audience" required maxLength={300} /></label>
        <label>Region (optional)<input name="region" maxLength={200} /></label>
        <label>Budget (₹)<Money name="budget" /></label>
        <label>Days<Money name="days" max={90} /></label>
      </div>
      {picked.mode === "manual" && <p>{picked.name} is not connected to CircumUniverse. Our staff run the campaign by hand and enter the results.</p>}
      <p>A request costs nothing. Nothing starts before you approve the proposal.</p>
      <button disabled={busy}>Request campaign</button>
    </form>
  );
}
function Staff({ campaign, leads, act, busy }) {
  const { status, version, id } = campaign, outside = campaign.channel !== "marketplace";
  const step = (next, extra = {}) => act("advance", { id, status: next, version, ...extra }, "Campaign updated");
  const submit = (next) => (e) => { e.preventDefault(); step(next, values(e.currentTarget)); };
  return <>
    {status === "requested" && <form onSubmit={submit(outside ? "review" : "proposed")}>
      <label>Proposal<textarea name="proposal" required maxLength={1000} rows={4} /></label>
      <label>Management fee (₹, optional)<Money name="fee" min={0} required={false} /></label>
      <button disabled={busy}>{outside ? "Send for a second check" : "Send proposal"}</button>
    </form>}
    {status === "review" && (campaign.can_review
      ? <div className="actions"><button disabled={busy} onClick={() => step("proposed")}>Send to the customer</button><button className="plain" disabled={busy} onClick={() => step("requested", { reason: "Returned at the second check" })}>Return for changes</button></div>
      : <p>Another staff member must check this proposal.</p>)}
    {status === "approved" && <form onSubmit={submit("active")}>
      {outside && <label>Campaign reference in the advertising account<input name="reference" required maxLength={120} /></label>}
      <button disabled={busy}>Start campaign</button>
    </form>}
    {["active", "ended"].includes(status) && <form onSubmit={submit("completed")}>
      <label>Total spend (₹)<Money name="spend" min={0} max={campaign.budget} defaultValue={campaign.spend} /></label>
      <button disabled={busy}>Complete campaign</button>
    </form>}
    {["active", "ended", "completed"].includes(status) && <>
      <form onSubmit={(e) => { e.preventDefault(); act("ad_result", { campaign: id, ...values(e.currentTarget) }, "Results saved"); }}>
        <h3>Enter results for one day</h3>
        <div className="fields">
          <label>Date<input type="date" name="day" required /></label>
          <label>Impressions<Money name="impressions" min={0} /></label>
          <label>Clicks<Money name="clicks" min={0} /></label>
          <label>Source of these numbers<input name="source" required maxLength={200} /></label>
        </div>
        <button disabled={busy}>Save results</button>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); act("ad_entry", { campaign: id, ...values(e.currentTarget) }, "Record added"); }}>
        <h3>Record money</h3>
        <div className="fields">
          <label>Kind<select name="kind"><option value="spend">Spend</option><option value="refund">Refund</option><option value="adjustment">Adjustment</option></select></label>
          <label>Amount (₹)<Money name="amount" min={undefined} /></label>
          <label>Note<input name="note" required maxLength={300} /></label>
        </div>
        <button disabled={busy}>Add record</button>
      </form>
    </>}
    {["requested", "proposed", "active"].includes(status) && <details><summary>{status === "active" ? "Stop campaign" : "Decline request"}</summary>
      <form onSubmit={submit(status === "active" ? "ended" : "cancelled")}>
        <label>Reason for the customer<input name="reason" required maxLength={300} /></label>
        <button disabled={busy}>{status === "active" ? "Stop now" : "Decline"}</button>
      </form>
    </details>}
    {!["ended", "completed", "cancelled"].includes(status) && <form onSubmit={(e) => { e.preventDefault(); act("ad_creative", { campaign: id, ...values(e.currentTarget) }, "Creative sent to the customer"); }}>
      <h3>Add a creative</h3>
      <label>Headline<input name="headline" required maxLength={90} /></label>
      <label>Text<textarea name="body" required maxLength={300} rows={3} /></label>
      <button disabled={busy}>Add creative</button>
    </form>}
    <p>{inquiries(leads.leads)}, {leads.qualified} qualified by the supplier.</p>
  </>;
}
function Customer({ campaign, act, busy }) {
  const { id, status, version } = campaign, [asking, ask] = useState("");
  const step = (next, extra = {}) => act("advance", { id, status: next, version, ...extra }, "Campaign updated");
  return <>
    {status === "proposed" && <p>You approve a budget of {money(campaign.budget)}{campaign.fee > 0 && ` and a management fee of ${money(campaign.fee)}`}. CircumUniverse does not charge your card for this. Staff agree the payment with you.</p>}
    <div className="actions">
      {status === "proposed" && <button disabled={busy} onClick={() => step("approved")}>Approve proposal</button>}
      {status === "proposed" && <button className="plain" onClick={() => ask("requested")}>Ask for changes</button>}
      {["requested", "review", "proposed", "approved"].includes(status) && <button className="plain" onClick={() => ask("cancelled")}>Cancel campaign</button>}
      {status === "active" && <button className="plain" onClick={() => ask("ended")}>Stop campaign</button>}
    </div>
    {asking && <form onSubmit={(e) => { e.preventDefault(); step(asking, values(e.currentTarget)); }}>
      <label>{{ cancelled: "Why do you cancel?", ended: "Why do you stop?", requested: "What must change?" }[asking]}<input name="reason" required maxLength={300} ref={(e) => e?.focus()} /></label>
      <div className="actions"><button disabled={busy}>{{ cancelled: "Confirm cancellation", ended: "Stop now", requested: "Send" }[asking]}</button><button type="button" className="plain" onClick={() => ask("")}>Back</button></div>
    </form>}
  </>;
}
function Creative({ item, staff, act, busy }) {
  const [refusing, refuse] = useState(false);
  return (
    <li>
      <div><strong>{item.headline}</strong><p>{item.body}</p><small>{{ draft: "Waiting for a decision", approved: "Approved", rejected: "Rejected: " + item.reason }[item.state]}</small></div>
      {!staff && item.state === "draft" && (refusing
        ? <form onSubmit={(e) => { e.preventDefault(); act("ad_creative_decide", { id: item.id, decision: "rejected", ...values(e.currentTarget) }, "Creative rejected"); }}>
          <label>Reason<input name="reason" required maxLength={300} /></label><button disabled={busy}>Reject creative</button>
        </form>
        : <div className="actions"><button disabled={busy} onClick={() => act("ad_creative_decide", { id: item.id, decision: "approved" }, "Creative approved")}>Approve creative</button><button className="plain" onClick={() => refuse(true)}>Reject</button></div>)}
    </li>
  );
}
function Detail({ api, run, busy, id, staff, channels, changed, close }) {
  const state = useCommand(api, "ad_detail", { id }), heading = useRef(null);
  useEffect(() => { heading.current.focus(); }, []);
  const act = async (action, body, message) => {
    if (await run(action, body, null, message)) { state.reload(); changed(); }
  };
  return (
    <section aria-labelledby="ad-title">
      <h2 id="ad-title" tabIndex={-1} ref={heading}>Campaign {id}</h2>
      <button className="plain" onClick={close}>Close</button>
      <Loaded state={state}>
        {({ campaign: c, creatives, entries, results, steps, leads }) => {
          const total = results.reduce((t, r) => ({ impressions: t.impressions + r.impressions, clicks: t.clicks + r.clicks }), { impressions: 0, clicks: 0 });
          return <>
            <p><strong>{c.title}</strong>{staff && `, ${c.name}`}. {channels.find((x) => x.code === c.channel)?.name}. {label(c.status, staff)}.</p>
            <dl>
              <div><dt>Objective</dt><dd>{c.objective}</dd></div>
              <div><dt>Audience</dt><dd>{c.audience}{c.region && ", " + c.region}</dd></div>
              <div><dt>Budget</dt><dd>{money(c.budget)} for {c.days} days</dd></div>
              <div><dt>Management fee</dt><dd>{c.fee ? money(c.fee) : "None"}</dd></div>
              <div><dt>Spend recorded</dt><dd>{money(c.spend)}</dd></div>
              {c.proposal && <div><dt>Proposal</dt><dd>{c.proposal}</dd></div>}
              {c.reason && <div><dt>Last reason</dt><dd>{c.reason}</dd></div>}
            </dl>
            {staff ? <Staff key={c.version} campaign={c} leads={leads} act={act} busy={busy} /> : <Customer key={c.version} campaign={c} act={act} busy={busy} />}
            <h3>Creatives</h3>
            {creatives.length ? <ul className="ad-list">{creatives.map((x) => <Creative key={x.id} item={x} staff={staff} act={act} busy={busy} />)}</ul> : <p>No creatives yet.</p>}
            <h3>Results</h3>
            <p>{inquiries(leads.leads)} came from this campaign. The supplier marked {leads.qualified} as qualified.</p>
            {results.length ? <>
              <p>Staff entered these numbers from the source in each row. {total.impressions.toLocaleString("en-IN")} impressions and {total.clicks.toLocaleString("en-IN")} clicks in the days below.</p>
              <div className="scroll" role="region" aria-label="Results by day" tabIndex={0}><table>
                <thead><tr><th scope="col">Date</th><th scope="col">Impressions</th><th scope="col">Clicks</th><th scope="col">Source</th></tr></thead>
                <tbody>{results.map((r) => <tr key={r.day}><th scope="row">{day(r.day)}</th><td>{r.impressions.toLocaleString("en-IN")}</td><td>{r.clicks.toLocaleString("en-IN")}</td><td>{r.source}</td></tr>)}</tbody>
              </table></div>
            </> : <p>{c.channel === "marketplace" ? "CircumUniverse counts inquiries. It does not count impressions or clicks in search." : "No results entered yet."}</p>}
            <h3>Money records</h3>
            {entries.length ? <ul className="ad-list">{entries.map((x) => <li key={x.id}><span>{kinds[x.kind]}{x.note && ": " + x.note}<small>{day(x.created)}</small></span><strong>{money(x.amount)}</strong></li>)}</ul> : <p>No money is recorded.</p>}
            <h3>History</h3>
            <ol className="ad-list">{steps.map((x, i) => <li key={i}><span>{label(x.status, staff)}{x.note && ": " + x.note}<small>{day(x.at)}</small></span></li>)}</ol>
          </>;
        }}
      </Loaded>
    </section>
  );
}
function Advertising({ api, run, busy }) {
  const [filter, setFilter] = useState({ status: "", page: 0 }), [open, show] = useState(null);
  const state = useCommand(api, "ads_overview", filter);
  const send = async (action, body, message) => {
    const done = await run(action, { ...body, ...(body.listing ? { listing: Number(body.listing) } : {}) }, null, message);
    if (done) state.reload();
    return done;
  };
  return (
    <div className="advertising">
      <Loaded state={state}>
        {(d) => <>
          <p>{d.staff ? "Each customer approves the budget, the fee and the creative before a campaign starts." : "Ask our staff to promote a listing. You approve the budget and the text before anything starts."}</p>
          {!d.staff && <details><summary>Request a campaign</summary><Request listings={d.listings} channels={d.channels} send={send} busy={busy} /></details>}
          <label>Show<select value={filter.status} onChange={(e) => setFilter({ status: e.target.value, page: 0 })}><option value="">All campaigns</option>{Object.keys(states).map((s) => <option key={s} value={s}>{label(s, d.staff)}</option>)}</select></label>
          {d.campaigns.length ? <ul className="ad-list">{d.campaigns.map((c) => <li key={c.id}>
            <span><strong>{c.title}</strong>{d.staff && `, ${c.name}`}<small>{d.channels.find((x) => x.code === c.channel)?.name}. {label(c.status, d.staff)}. {money(c.spend)} of {money(c.budget)} spent. {inquiries(c.leads)}.</small></span>
            <button className="plain" aria-label={`Open campaign ${c.id}: ${c.title}`} onClick={() => show(c.id)}>Open</button>
          </li>)}</ul> : <p>{filter.status ? "No campaigns in this state." : "No campaigns yet."}</p>}
          {(filter.page > 0 || d.more) && <div className="actions">
            <button className="plain" disabled={!filter.page} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>Previous</button><span>Page {filter.page + 1}</span>
            <button className="plain" disabled={!d.more} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Next</button>
          </div>}
          {open && <Detail key={open} api={api} run={run} busy={busy} id={open} staff={d.staff} channels={d.channels} changed={state.reload} close={() => show(null)} />}
          {d.staff && <details><summary>Channel status</summary><ul className="ad-list">{d.channels.map((c) => <li key={c.code}><span>{c.name}<small>{c.mode === "native" ? "Runs inside CircumUniverse." : "Not connected. Staff run it by hand. A connection needs: " + c.needs.join(", ") + "."}</small></span></li>)}</ul></details>}
        </>}
      </Loaded>
    </div>
  );
}
export const pages = { Advertising };
