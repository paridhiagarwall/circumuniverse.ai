import { useRef, useState } from "react";
import { categories } from "../common.js";
import { Loaded, useCommand } from "../ui.jsx";
import { Heading } from "./parts.jsx";
const text = (v) => (v === null || v === undefined ? "" : String(v));
const today = () => new Date().toISOString().slice(0, 10);
function Invite({ api, product, saved, chosen, choose }) {
  const viewed = useCommand(api, "viewed_products");
  return (
    <fieldset>
      <legend>Invite suppliers (optional)</legend>
      <p>Every verified supplier can see an open request. Invited suppliers also get a notice.</p>
      <Loaded state={viewed}>
        {(d) => {
          const list = product && !d.products.some((p) => p.id === product.id) ? [product, ...d.products] : d.products;
          return list.length > 0 && <div className="fields"><label>Ask about a product you viewed<select name="listing" defaultValue={product?.id ?? ""}><option value="">None</option>{list.map((p) => <option key={p.id} value={p.id}>{p.title}, {p.name}</option>)}</select></label></div>;
        }}
      </Loaded>
      {saved.length > 0 && <div role="group" aria-label="Saved suppliers">{saved.map((s) => <label className="pick" key={s.id}>
        <input type="checkbox" checked={chosen.includes(s.id)} disabled={!chosen.includes(s.id) && chosen.length >= 9} onChange={(e) => choose(e.target.checked ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))} />
        {s.name}, {s.city}
      </label>)}</div>}
    </fieldset>
  );
}
// Creates a request, or edits an open one when `request` is given. `start` copies the text of an earlier request.
export function RequestForm({ api, run, busy, saved = [], request, start, product, done, close }) {
  const from = request || start || {}, box = useRef(null);
  const [specs, setSpecs] = useState(() => (from.specs ?? []).map((s) => ({ ...s, key: crypto.randomUUID() }))), [chosen, choose] = useState([]);
  const set = (i, key, value) => setSpecs(specs.map((s, n) => (n === i ? { ...s, [key]: value } : s)));
  async function send(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget), get = (k) => text(form.get(k)).trim();
    const body = {
      title: get("title"), qty: Number(get("qty")), category: get("category"), city: get("city"), needed: get("needed"), notes: get("notes"),
      specs: specs.map(({ name, value }) => ({ name, value })), ...(get("days") ? { days: Number(get("days")) } : {}),
      ...(request ? { id: request.id, version: request.version } : { suppliers: chosen, ...(get("listing") ? { listing: Number(get("listing")) } : {}) }),
    };
    if (await run(request ? "rfq_edit" : "rfq", body, null, request ? "Request updated" : "Request shared with verified suppliers")) done();
  }
  return (
    <section aria-labelledby="request-form">
      <Heading id="request-form">{request ? "Edit request" : "New request"}</Heading>
      {request?.quoted && <p>Suppliers already quoted. A change of the text makes a new revision, and each supplier must confirm or revise before you can accept.</p>}
      <form onSubmit={send}>
        <div className="fields">
          <label className="whole">What do you need?<input name="title" required maxLength={300} defaultValue={from.title ?? product?.title ?? ""} /></label>
          <label>Quantity<input name="qty" type="number" required min={1} max={2147483647} step={1} defaultValue={from.qty ?? ""} /></label>
          <label>Category<select name="category" defaultValue={from.category ?? product?.category ?? ""}><option value="">Not stated</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Delivery city<input name="city" maxLength={60} defaultValue={text(from.city)} /></label>
          <label>Needed by<input name="needed" type="date" min={today()} defaultValue={from.needed >= today() ? from.needed : ""} /></label>
          <label>{request ? "Extend: days from today" : "Open for days"}<input name="days" type="number" min={1} max={90} step={1} required={!request} defaultValue={request ? "" : 30} /></label>
        </div>
        <fieldset ref={box}>
          <legend>Specifications ({specs.length} of 10)</legend>
          {specs.map((s, i) => <div className="fields" key={s.key}>
            <label>Name {i + 1}<input required maxLength={40} value={s.name} onChange={(e) => set(i, "name", e.target.value)} /></label>
            <label>Value {i + 1}<input required maxLength={120} value={s.value} onChange={(e) => set(i, "value", e.target.value)} /></label>
            <button type="button" className="plain" aria-label={"Remove specification " + (i + 1)} onClick={() => setSpecs(specs.filter((_, n) => n !== i))}>Remove</button>
          </div>)}
          <div className="actions"><button type="button" className="plain" disabled={specs.length >= 10} onClick={() => {
            setSpecs([...specs, { key: crypto.randomUUID(), name: "", value: "" }]);
            setTimeout(() => box.current?.querySelectorAll(".fields")[specs.length]?.querySelector("input").focus());
          }}>Add specification</button></div>
        </fieldset>
        <label>Notes (optional)<textarea name="notes" maxLength={1000} defaultValue={text(from.notes)} /></label>
        {!request && <Invite api={api} product={product} saved={saved} chosen={chosen} choose={choose} />}
        <div className="actions">
          <button className="primary" disabled={busy}>{request ? "Save request" : "Send request"}</button>
          <button type="button" className="plain" onClick={close}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
