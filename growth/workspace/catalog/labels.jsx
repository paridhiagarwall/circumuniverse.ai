import { money } from "../ui.jsx";
export const stock = { in_stock: "In stock", made_to_order: "Made to order", out_of_stock: "Out of stock" };
export const billing = { once: "One-time", month: "Per month", year: "Per year", visit: "Per visit", user: "Per user" };
export const status = { live: "Live", over_limit: "Not shown: plan limit", archived: "Archived", held: "Hidden by staff" };
export const options = (map, first) => [["", first], ...Object.entries(map)].map(([value, label]) => <option key={value} value={value}>{label}</option>);
export const days = (n) => (n === null || n === undefined ? "Not stated" : n === 1 ? "1 day" : n + " days");
export const price = (p) => money(p.price) + (p.billing_unit && p.billing_unit !== "once" ? " " + billing[p.billing_unit].toLowerCase() : "");
export function download(name, text) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
