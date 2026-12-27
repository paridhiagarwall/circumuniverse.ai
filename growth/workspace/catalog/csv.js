// Small CSV reader and writer. Handles quotes, doubled quotes, line breaks in cells, CRLF and a byte order mark.
export const columns = ["title", "category", "details", "price", "minimum", "sku", "lead_days", "stock", "billing_unit"];
export const required = columns.slice(0, 5);
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = []; cell = "";
    } else cell += ch;
  }
  if (quoted) throw Error("A quoted cell is not closed");
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
// A spreadsheet runs cells that begin with these characters as formulas. A leading apostrophe makes them text.
const risky = /^\s*[=+\-@]|^[\t\r]/;
export function toCsv(header, rows) {
  const safe = (value) => {
    const text = String(value ?? "");
    const plain = risky.test(text) ? "'" + text : text;
    return /[",\r\n]/.test(plain) ? '"' + plain.replaceAll('"', '""') + '"' : plain;
  };
  return [header, ...rows].map((row) => row.map(safe).join(",")).join("\r\n") + "\r\n";
}
// Reads a product file. `line` is the row number that a spreadsheet shows.
export function readProducts(text) {
  const [head, ...rest] = parseCsv(text);
  const names = (head ?? []).map((name) => name.trim().toLowerCase().replaceAll(" ", "_"));
  const missing = required.filter((name) => !names.includes(name));
  if (missing.length) throw Error("Add these columns to the first row: " + missing.join(", "));
  const products = [];
  for (const [index, cells] of rest.entries()) {
    if (cells.every((v) => !v.trim())) continue;
    const values = {};
    for (const name of columns) {
      const at = names.indexOf(name);
      // Undo the apostrophe that an export adds.
      if (at >= 0) values[name] = (cells[at] ?? "").trim().replace(/^'(?=[=+\-@])/, "");
    }
    products.push({ line: index + 2, values });
  }
  return products;
}
// The API accepts small request bodies. Groups stay below its limit and keep the file order.
export function batches(products, limit = 10000) {
  const groups = [];
  let size = Infinity;
  for (const product of products) {
    const bytes = new TextEncoder().encode(JSON.stringify(product.values)).length + 1;
    if (size + bytes > limit) { groups.push([]); size = 0; }
    groups.at(-1).push(product);
    size += bytes;
  }
  return groups;
}
