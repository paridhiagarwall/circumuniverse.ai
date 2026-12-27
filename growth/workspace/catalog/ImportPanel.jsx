import { useEffect, useRef, useState } from "react";
import { batches, columns, readProducts, toCsv } from "./csv.js";
import { download } from "./labels.jsx";
const LIMIT = 200, SHOWN = 10;
export function ImportPanel({ api, done, close }) {
  const [file, setFile] = useState(null), [report, setReport] = useState(null), [error, fail] = useState(""), [progress, setProgress] = useState("");
  const heading = useRef(null);
  useEffect(() => { heading.current.focus(); }, []);
  async function open(e) {
    const [picked] = e.target.files;
    setFile(null); setReport(null); fail("");
    if (!picked) return;
    try {
      if (picked.size > 1000000) throw Error("Use a file up to 1 MB");
      const products = readProducts(await picked.text());
      if (!products.length) throw Error("The file has no product rows");
      if (products.length > LIMIT) throw Error(`The file has ${products.length} products. Split it into files of up to ${LIMIT}.`);
      setFile({ name: picked.name, products });
    } catch (e) {
      fail(e.message);
    }
  }
  async function send() {
    const total = { added: 0, updated: 0, invalid: [] }, seen = new Map(), products = [];
    // The API sees one group at a time, so repeats across groups are found here.
    for (const product of file.products) {
      const sku = product.values.sku?.toLowerCase();
      if (sku && seen.has(sku)) total.invalid.push({ ...product, reason: "This SKU is already in row " + seen.get(sku) });
      else products.push(product);
      if (sku && !seen.has(sku)) seen.set(sku, product.line);
    }
    let finished = 0;
    fail("");
    try {
      for (const group of batches(products)) {
        setProgress(`Importing ${finished} of ${products.length}…`);
        const result = await api("catalog_import", { rows: group.map((p) => p.values) });
        total.added += result.added;
        total.updated += result.updated;
        for (const { row, reason } of result.invalid) total.invalid.push({ ...group[row - 1], reason });
        finished += group.length;
      }
    } catch (e) {
      fail(`${e.message}. The import stopped.`);
      for (const product of products.slice(finished)) total.invalid.push({ ...product, reason: "Not confirmed: the import stopped" });
    }
    total.invalid.sort((a, b) => a.line - b.line);
    setProgress("");
    setReport(total);
    setFile(null);
    done();
  }
  const errors = () => download("product-import-errors.csv", toCsv(["row", "reason", ...columns], report.invalid.map((r) => [r.line, r.reason, ...columns.map((name) => r.values[name])])));
  return (
    <section aria-labelledby="import-title">
      <h2 id="import-title" tabIndex={-1} ref={heading}>Import products</h2>
      <p>Use a CSV file with up to {LIMIT} products. A row with a known SKU updates that product. In such a row, an empty optional cell keeps the current value.</p>
      <p>Required columns: title, category, details, price, minimum. Optional columns: sku, lead_days, stock, billing_unit.</p>
      <div className="actions">
        <button type="button" className="plain" onClick={() => download("product-template.csv", toCsv(columns, [["Example carton", "Physical", "5 ply, 400 x 300 x 250 mm", 42, 500, "CARTON-1", 7, "in_stock", ""]]))}>Download template</button>
        <button type="button" className="plain" onClick={close}>Close import</button>
      </div>
      <div className="fields"><label>CSV file<input type="file" accept=".csv,text/csv" disabled={Boolean(progress)} onChange={open} /></label></div>
      {error && <p role="alert">{error}</p>}
      {file && <>
        <h3>Preview: {file.name}</h3>
        <p>{file.products.length} {file.products.length === 1 ? "product" : "products"} found{file.products.length > SHOWN ? `. The first ${SHOWN} are shown` : ""}. Nothing is saved yet.</p>
        <div className="scroll" role="region" aria-label="Import preview" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Row</th>{columns.map((name) => <th scope="col" key={name}>{name}</th>)}</tr></thead>
            <tbody>{file.products.slice(0, SHOWN).map((p) => <tr key={p.line}><td>{p.line}</td>{columns.map((name) => <td key={name} className={name === "details" || name === "title" ? "wide" : undefined}>{p.values[name]}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <button type="button" disabled={Boolean(progress)} onClick={send}>Import {file.products.length} {file.products.length === 1 ? "product" : "products"}</button>
      </>}
      {progress && <p role="status">{progress}</p>}
      {report && <div>
        <p role="status">{report.added} added, {report.updated} updated, {report.invalid.length} not imported.</p>
        {report.invalid.length > 0 && <>
          <ul>{report.invalid.slice(0, SHOWN).map((r) => <li key={r.line}>Row {r.line}: {r.reason}</li>)}</ul>
          {report.invalid.length > SHOWN && <p>The file lists all {report.invalid.length} rows.</p>}
          <button type="button" className="plain" onClick={errors}>Download error list</button>
        </>}
      </div>}
    </section>
  );
}
