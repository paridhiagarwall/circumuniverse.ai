import { useEffect, useRef, useState } from "react";
import { Loaded, money, useCommand } from "../ui.jsx";
import { billing, days, options, price, stock } from "./labels.jsx";
const MAX = 4;
const none = "Not stated";
function Table({ api, ids }) {
  const state = useCommand(api, "catalog_compare", { ids }), heading = useRef(null);
  useEffect(() => { heading.current.focus(); }, []);
  return (
    <section aria-labelledby="compare-title">
      <h2 id="compare-title" tabIndex={-1} ref={heading}>Side by side</h2>
      <Loaded state={state} empty={(d) => !d.products.length && <p>These products are no longer published.</p>}>
        {({ products, missing }) => {
          const names = [...new Map(products.flatMap((p) => p.attributes).map((a) => [a.name.toLowerCase(), a.name]))];
          const rows = [
            ["Supplier", (p) => p.name + ", " + p.city],
            ["Verified rating", (p) => (p.ratings ? `${p.rating} of 5 (${p.ratings})` : "No ratings yet")],
            ["Type", (p) => p.category],
            ["Price", price],
            ["Minimum order", (p) => p.minimum.toLocaleString("en-IN")],
            ["Price tiers", (p) => (p.tiers.length ? <ul>{p.tiers.map((t) => <li key={t.minimum}>{t.minimum.toLocaleString("en-IN")} or more: {money(t.price)}</li>)}</ul> : "None")],
            ["Stock", (p) => stock[p.stock] || none],
            ["Lead time", (p) => days(p.lead_days)],
            ["Billing", (p) => billing[p.billing_unit] || (p.category === "Physical" ? "Per order" : none)],
            ["Demo", (p) => (p.demo ? "Offered" : p.category === "Physical" ? "Not applicable" : none)],
            ["SKU", (p) => p.sku || none],
            ...names.map(([key, name]) => [name, (p) => p.attributes.find((a) => a.name.toLowerCase() === key)?.value || none, "attribute-" + key]),
            ["Variants", (p) => (p.variants.length ? <ul>{p.variants.map((v) => <li key={v.sku}>{v.label} ({v.sku}){v.price ? ": " + money(v.price) : ""}</li>)}</ul> : "None")],
            ["Description", (p) => p.details],
          ];
          return <>
            {missing.length > 0 && <p role="status">{missing.length} of the chosen products {missing.length === 1 ? "is" : "are"} no longer published.</p>}
            <div className="scroll" role="region" aria-label="Product comparison" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Detail</th>{products.map((p) => <th scope="col" className="wide" key={p.id}>{p.title}{p.sponsored && <small>Sponsored</small>}</th>)}</tr></thead>
                <tbody>{rows.map(([label, show, key]) => <tr key={key || label}><th scope="row">{label}</th>{products.map((p) => <td className="wide" key={p.id}>{show(p)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </>;
        }}
      </Loaded>
    </section>
  );
}
function Finder({ api, savedIds, save, busy }) {
  const [query, setQuery] = useState("page=0");
  // The marketplace search is a GET request, so the empty command body is dropped.
  const state = useCommand((action) => api(action), "state?" + query);
  const go = (page) => { const next = new URLSearchParams(query); next.set("page", page); setQuery(next.toString()); };
  const page = Number(new URLSearchParams(query).get("page"));
  return (
    <section aria-labelledby="find-title">
      <h2 id="find-title">Find products to save</h2>
      <form className="fields" onSubmit={(e) => {
        e.preventDefault();
        const next = new URLSearchParams([...new FormData(e.currentTarget)].filter(([, v]) => v));
        next.set("page", 0);
        setQuery(next.toString());
      }}>
        <label>Search<input name="q" type="search" maxLength={100} /></label>
        <label>City<input name="city" maxLength={60} /></label>
        <label>Maximum price (₹)<input name="maxPrice" type="number" min={1} max={999999999} step={1} /></label>
        <label>Minimum order at most<input name="maxMinimum" type="number" min={1} max={999999999} step={1} /></label>
        <label>Stock<select name="stock">{options(stock, "Any")}</select></label>
        <label>Verified rating<select name="rating">{options({ 3: "3 or more", 4: "4 or more", 5: "5" }, "Any")}</select></label>
        <label>Sort by<select name="sort">{options({ price: "Lowest price", newest: "Newest" }, "Relevance")}</select></label>
        <button>Search</button>
      </form>
      <Loaded state={state} empty={(d) => !d.listings.length && <p>No products match these filters.</p>}>
        {(d) => <ul className="items">{d.listings.map((p) => <li key={p.id}>
          <div>
            <strong>{p.title}</strong>
            <small>{p.sponsored ? "Sponsored · " : ""}{p.name}, {p.city} · {price(p)} · Minimum {p.minimum.toLocaleString("en-IN")} · {stock[p.stock] || "Stock not stated"}</small>
          </div>
          <button className="plain" disabled={busy || savedIds.includes(p.id)} aria-label={(savedIds.includes(p.id) ? "Saved: " : "Save ") + p.title} onClick={() => save(p)}>{savedIds.includes(p.id) ? "Saved" : "Save"}</button>
        </li>)}</ul>}
      </Loaded>
      {state.data && (page > 0 || state.data.more) && <div className="actions">
        <button className="plain" disabled={!page || state.loading} onClick={() => go(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button className="plain" disabled={!state.data.more || state.loading} onClick={() => go(page + 1)}>Next</button>
      </div>}
    </section>
  );
}
export function Compare({ api, run, busy }) {
  const saved = useCommand(api, "saved_products"), [chosen, choose] = useState([]), [shown, show] = useState(null);
  const change = async (action, product, message) => {
    if (!(await run(action, { id: product.id }, null, message))) return;
    if (action === "unsave_product") { choose((ids) => ids.filter((id) => id !== product.id)); show(null); }
    saved.reload();
  };
  const savedIds = saved.data?.products.map((p) => p.id) ?? [];
  // An archived product leaves the saved list, so it also leaves the choice.
  const picked = chosen.filter((id) => savedIds.includes(id));
  return (
    <div className="catalog">
      <section aria-labelledby="saved-title">
        <h2 id="saved-title">Saved products</h2>
        <Loaded state={saved}>
          {(d) => <>
            {d.unavailable > 0 && <p>{d.unavailable} saved {d.unavailable === 1 ? "product is" : "products are"} no longer published.</p>}
            {!d.products.length ? <p>No saved products. Search below and save the ones you want to compare.</p> : <>
              <p>Choose 2 to {MAX} products.</p>
              <ul className="items">{d.products.map((p) => <li key={p.id}>
                <label className="pick">
                  <input type="checkbox" checked={picked.includes(p.id)} disabled={!picked.includes(p.id) && picked.length >= MAX}
                    onChange={(e) => choose(e.target.checked ? [...picked, p.id] : picked.filter((id) => id !== p.id))} />
                  <span>{p.title}<small>{p.name}, {p.city} · {price(p)}</small></span>
                </label>
                <button className="plain" disabled={busy} aria-label={"Remove " + p.title} onClick={() => change("unsave_product", p, "Product removed from saved")}>Remove</button>
              </li>)}</ul>
              <button disabled={picked.length < 2} onClick={() => show(picked)}>Compare {picked.length} selected</button>
            </>}
          </>}
        </Loaded>
      </section>
      {shown && <Table key={shown.join()} api={api} ids={shown} />}
      <Finder api={api} savedIds={savedIds} busy={busy} save={(p) => change("save_product", p, "Product saved")} />
    </div>
  );
}
