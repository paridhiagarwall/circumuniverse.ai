import { pagesFor } from "../../route.js";
import { registry } from "../registry.js";
const home = {
  Dashboard: "Workspace",
  Discover: "Workspace",
  Notifications: "Workspace",
  Review: "Platform",
  Audit: "Platform",
  Membership: "Account",
  Team: "Account",
  "Account security": "Account",
};
const order = ["Workspace", "Sales", "Buying", "Catalog", "Platform", "Engagement", "Account"];
// A supplier's trade pages belong to Sales. A buyer's belong to Buying.
export function groupOf(page, me) {
  if (home[page]) return home[page];
  if (["Requests", "Leads", "Orders"].includes(page)) return me?.kind === "supplier" ? "Sales" : "Buying";
  if (page === "Storefront") return "Catalog";
  if (page === "Campaigns") return me?.kind === "supplier" ? "Catalog" : "Platform";
  return registry.find((entry) => entry.name === page)?.group || "";
}
const first = ["Dashboard", "Discover", "Notifications", "Leads", "Pipeline", "Storefront", "Products"];
const rank = (page) => first.indexOf(page) + 1 || 99;
export function groupsFor(me) {
  const pages = pagesFor(me);
  const place = (name) => order.indexOf(name) + 1 || 99;
  return [...new Set(pages.map((page) => groupOf(page, me)))]
    .sort((a, b) => place(a) - place(b))
    .map((name) => ({ name, pages: pages.filter((page) => groupOf(page, me) === name).sort((a, b) => rank(a) - rank(b)) }));
}
