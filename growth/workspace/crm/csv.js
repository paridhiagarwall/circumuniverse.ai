// Contact files. Import limits match crm_import, which reads at most 500 rows and 200 KB at a time.
export const batchSize = 200;
export const maxRows = 5000;
const columns = {
  name: ["name", "full name", "contact", "contact name"],
  company: ["company", "company name", "organization", "organisation", "business"],
  email: ["email", "e-mail", "email address"],
  phone: ["phone", "mobile", "phone number", "telephone"],
  tags: ["tags", "tag", "labels"],
};
export function parseCsv(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  const body = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') cell += body[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && body[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((value) => value.trim()));
}
// Returns { contacts } or { error }. Row numbers count data rows from 1.
export function readContacts(text) {
  const [head, ...rows] = parseCsv(text);
  if (!head) return { error: "This file is empty." };
  const names = head.map((h) => h.trim().toLowerCase());
  const place = Object.fromEntries(
    Object.entries(columns).map(([key, options]) => [key, names.findIndex((n) => options.includes(n))]),
  );
  if (place.name < 0) return { error: "Add a header row with a “name” column. Other columns: company, email, phone, tags." };
  if (!rows.length) return { error: "This file has a header but no contacts." };
  if (rows.length > maxRows) return { error: "Import up to " + maxRows.toLocaleString("en-IN") + " contacts from one file." };
  return {
    contacts: rows.map((row) =>
      Object.fromEntries(
        Object.entries(place)
          .filter(([, at]) => at >= 0)
          // Our own export puts an apostrophe before =, +, - and @.
          .map(([key, at]) => [key, (row[at] ?? "").trim().replace(/^'(?=[=+\-@])/, "")]),
      ),
    ),
  };
}
// A spreadsheet runs cells that start with these characters as formulas.
const safe = (value) => {
  const text = String(value ?? "");
  const plain = /^\s*[=+\-@]/.test(text) || /^[\t\r]/.test(text) ? "'" + text : text;
  return /[",\r\n]/.test(plain) ? '"' + plain.replaceAll('"', '""') + '"' : plain;
};
export const toCsv = (keys, rows) =>
  [keys, ...rows.map((row) => keys.map((key) => row[key]))].map((row) => row.map(safe).join(",")).join("\r\n") + "\r\n";
