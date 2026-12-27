import { useState } from "react";
import { Loaded, money, useCommand } from "../ui.jsx";
import { DetailPanel } from "./DetailPanel.jsx";
import { ImportPanel } from "./ImportPanel.jsx";
import { columns, toCsv } from "./csv.js";
import { days, download, options, status, stock } from "./labels.jsx";
const count = (list, name) => list.length + " " + name + (list.length === 1 ? "" : "s");
export function Products({ api, run, busy, move }) {
  const [filter, setFilter] = useState({ q: "", status: "", page: 0 }), [editing, edit] = useState(null), [importing, setImporting] = useState(false);
  const [note, tell] = useState(""), [error, fail] = useState("");
  const state = useCommand(api, "catalog_list", filter);
  const change = async (action, product, message) => {
    tell("");
    if (await run(action, { id: product.id }, null, message)) state.reload();
  };
  async function exportAll() {
    fail("");
    try {
      const { products } = await api("catalog_export", {});
      download("products.csv", toCsv(columns, products.map((p) => columns.map((name) => p[name]))));
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <div className="catalog">
      <div className="actions toolbar">
        <button onClick={() => { edit(null); setImporting(true); }}>Import CSV</button>
        <button className="plain" onClick={exportAll}>Export CSV</button>
        <button className="plain" onClick={() => move("Storefront")}>Add in Storefront</button>
      </div>
      {note && <p role="status">{note}</p>}
      {error && <p role="alert">{error}</p>}
      {importing && <ImportPanel api={api} done={state.reload} close={() => setImporting(false)} />}
      {editing && <DetailPanel key={editing.id} product={editing} api={api} close={() => edit(null)}
        saved={(p) => { edit(null); tell("Detail saved for " + p.title); state.reload(); window.scrollTo(0, 0); }} />}
      <section aria-label="Your products">
        <form className="fields" onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); setFilter({ q: form.get("q"), status: form.get("status"), page: 0 }); }}>
          <label>Search title, category or SKU<input name="q" type="search" maxLength={100} /></label>
          <label>Status<select name="status">{options(status, "All")}</select></label>
          <button>Search</button>
        </form>
        <Loaded state={state} empty={(d) => !d.products.length && <p>{filter.q || filter.status || filter.page ? "No products match this search." : "No products yet. Add one in Storefront or import a CSV file."}</p>}>
          {(d) => <>
            <p>{d.live} of {d.limit} live products used in your plan.</p>
            <div className="scroll" role="region" aria-label="Product table" tabIndex={0}>
              <table>
                <thead><tr>{["Product", "SKU", "Price", "Minimum order", "Stock", "Lead time", "Status", "Actions"].map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
                <tbody>{d.products.map((p) => <tr key={p.id}>
                  <th scope="row" className="wide">{p.title}<small>{p.category}</small></th>
                  <td>{p.sku || "None"}{p.variants.length > 0 && <small>{count(p.variants, "variant")}</small>}</td>
                  <td>{money(p.price)}{p.tiers.length > 0 && <small>{count(p.tiers, "tier")}</small>}</td>
                  <td>{p.minimum.toLocaleString("en-IN")}</td>
                  <td>{stock[p.stock] || "Not stated"}</td>
                  <td>{days(p.lead_days)}</td>
                  <td>{status[p.status]}</td>
                  <td><div className="actions">
                    <button className="plain" aria-label={"Edit detail of " + p.title} onClick={() => { setImporting(false); tell(""); edit(p); }}>Edit</button>
                    {["live", "over_limit"].includes(p.status) && <button className="plain" disabled={busy} aria-label={"Archive " + p.title} onClick={() => change("catalog_archive", p, "Product archived. Buyers no longer see it.")}>Archive</button>}
                    {p.status === "archived" && <button className="plain" disabled={busy} aria-label={"Restore " + p.title} onClick={() => change("catalog_restore", p, "Product restored")}>Restore</button>}
                  </div></td>
                </tr>)}</tbody>
              </table>
            </div>
          </>}
        </Loaded>
        {state.data && (filter.page > 0 || state.data.more) && <div className="actions">
          <button className="plain" disabled={!filter.page || state.loading} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>Previous</button>
          <span>Page {filter.page + 1}</span>
          <button className="plain" disabled={!state.data.more || state.loading} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Next</button>
        </div>}
      </section>
    </div>
  );
}
