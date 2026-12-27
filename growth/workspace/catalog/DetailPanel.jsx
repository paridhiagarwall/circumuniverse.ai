import { useEffect, useRef, useState } from "react";
import { billing, options, stock } from "./labels.jsx";
import { money } from "../ui.jsx";
const text = (v) => (v === null || v === undefined ? "" : String(v));
// One repeating group of inputs: attributes, price tiers or variants.
function Rows({ title, one, hint, max, fields, rows, change }) {
  const box = useRef(null);
  const set = (index, key, value) => change(rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const add = () => {
    change([...rows, { key: crypto.randomUUID(), ...Object.fromEntries(fields.map(([name]) => [name, ""])) }]);
    setTimeout(() => box.current?.querySelector(".fields:last-of-type input")?.focus());
  };
  return (
    <fieldset ref={box}>
      <legend>{title} ({rows.length} of {max})</legend>
      <p>{hint}</p>
      {rows.map((row, index) => (
        <div className="fields" key={row.key}>
          {fields.map(([name, label, props]) => (
            <label key={name}>{label} {index + 1}
              <input value={row[name]} onChange={(e) => set(index, name, e.target.value)} {...props} />
            </label>
          ))}
          <button type="button" className="plain" aria-label={`Remove ${one} ${index + 1}`} onClick={() => change(rows.filter((_, i) => i !== index))}>Remove</button>
        </div>
      ))}
      <button type="button" className="plain" disabled={rows.length >= max} onClick={add}>Add {one}</button>
    </fieldset>
  );
}
const keyed = (list, names) => list.map((row) => ({ key: crypto.randomUUID(), ...Object.fromEntries(names.map((n) => [n, text(row[n])])) }));
const whole = { type: "number", min: 1, step: 1, max: 2147483647, inputMode: "numeric" };
export function DetailPanel({ product, api, saved, close }) {
  const [f, set] = useState(() => ({
    sku: text(product.sku), lead_days: text(product.lead_days), stock: text(product.stock), billing_unit: text(product.billing_unit), demo: product.demo,
    attributes: keyed(product.attributes, ["name", "value"]), tiers: keyed(product.tiers, ["minimum", "price"]), variants: keyed(product.variants, ["label", "sku", "price"]),
  }));
  const [error, fail] = useState(""), [saving, wait] = useState(false), heading = useRef(null);
  const service = product.category !== "Physical";
  const put = (key) => (e) => set({ ...f, [key]: e.target.value });
  useEffect(() => { heading.current.focus(); }, []);
  async function save(e) {
    e.preventDefault();
    wait(true);
    fail("");
    try {
      await api("catalog_save", {
        id: product.id, version: product.version, sku: f.sku, lead_days: f.lead_days, stock: f.stock,
        ...(service ? { billing_unit: f.billing_unit, demo: f.demo } : {}),
        attributes: f.attributes.map(({ name, value }) => ({ name, value })),
        tiers: f.tiers.map(({ minimum, price }) => ({ minimum, price })),
        variants: f.variants.map(({ label, sku, price }) => ({ label, sku, price })),
      });
      saved(product);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <section aria-labelledby="detail-title">
      <h2 id="detail-title" tabIndex={-1} ref={heading}>Edit detail: {product.title}</h2>
      <p>Listed at {money(product.price)}, minimum order {product.minimum.toLocaleString("en-IN")}. Change the title, description or price in Storefront.</p>
      <form onSubmit={save}>
        <div className="fields">
          <label>SKU<input value={f.sku} onChange={put("sku")} maxLength={40} autoComplete="off" /></label>
          <label>Lead time in days<input type="number" min={0} max={365} step={1} value={f.lead_days} onChange={put("lead_days")} /></label>
          <label>Stock status<select value={f.stock} onChange={put("stock")}>{options(stock, "Not stated")}</select></label>
          {service && <label>Billing unit<select value={f.billing_unit} onChange={put("billing_unit")}>{options(billing, "Not stated")}</select></label>}
        </div>
        {service && <label className="pick"><input type="checkbox" checked={f.demo} onChange={(e) => set({ ...f, demo: e.target.checked })} />We offer a demo</label>}
        <Rows title="Attributes" one="attribute" max={12} hint="For example: Ply, 5." rows={f.attributes} change={(attributes) => set({ ...f, attributes })}
          fields={[["name", "Name", { required: true, maxLength: 40 }], ["value", "Value", { required: true, maxLength: 120 }]]} />
        <Rows title="Price tiers" one="price tier" max={5} hint="Quantities go up. The unit price stays the same or goes down." rows={f.tiers} change={(tiers) => set({ ...f, tiers })}
          fields={[["minimum", "Minimum quantity", { required: true, ...whole, min: product.minimum }], ["price", "Unit price (₹)", { required: true, ...whole, max: product.price }]]} />
        <Rows title="Variants" one="variant" max={20} hint="Leave the price empty to use the listed price." rows={f.variants} change={(variants) => set({ ...f, variants })}
          fields={[["label", "Label", { required: true, maxLength: 60 }], ["sku", "Variant SKU", { required: true, maxLength: 40 }], ["price", "Price (₹)", whole]]} />
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button disabled={saving}>Save detail</button>
          <button type="button" className="plain" onClick={close}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
