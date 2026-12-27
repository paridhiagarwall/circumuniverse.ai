const whole = { type: "number", step: 1, max: 2147483647 };
// Sends a first quotation, a revision, or a private offer for an inquiry.
export function QuoteForm({ request, quote, inquiry, title, run, busy, done }) {
  async function send(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget), read = (k) => (form.get(k) === "" ? undefined : Number(form.get(k)));
    const offer = { total: read("total"), freight: read("freight") ?? 0, days: read("days"), lead_days: read("lead_days"), minimum: read("minimum"), terms: form.get("terms"), note: form.get("note") };
    const [action, about] = inquiry ? ["quote_inquiry", { lead: inquiry, qty: read("qty"), title: form.get("title") }] : [quote ? "revise_quote" : "quote", { request: request.id, version: request.version }];
    if (await run(action, { ...about, ...offer }, null, quote ? "Quotation revised" : "Quotation sent")) done();
  }
  const v = quote || {};
  return (
    <form className="fields" onSubmit={send}>
      {inquiry && <label className="whole">What do you offer?<input name="title" required maxLength={300} defaultValue={title} /></label>}
      {inquiry && <label>Quantity<input name="qty" required min={1} {...whole} /></label>}
      <label>Total with freight (₹)<input name="total" required min={1} {...whole} defaultValue={v.total ?? ""} /></label>
      <label>Freight in the total (₹)<input name="freight" min={0} {...whole} defaultValue={v.freight ?? 0} /></label>
      <label>Lead time in days<input name="lead_days" {...whole} min={0} max={365} defaultValue={v.lead_days ?? ""} /></label>
      <label>Minimum order<input name="minimum" min={1} {...whole} defaultValue={v.minimum ?? ""} /></label>
      <label>Valid for days<input name="days" required {...whole} min={1} max={90} defaultValue={14} /></label>
      <label className="whole">Payment and delivery terms<input name="terms" required maxLength={300} defaultValue={v.terms ?? ""} /></label>
      <label className="whole">Note (optional)<textarea name="note" maxLength={500} defaultValue={v.note ?? ""} /></label>
      <button className="primary" disabled={busy}>{quote ? "Send revision" : "Send quotation"}</button>
    </form>
  );
}
