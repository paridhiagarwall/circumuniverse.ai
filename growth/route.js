import { registry } from "./workspace/registry.js";
// Hash routes keep the page across reload and browser Back without server rewrites.
export const publicPages = ["Discover", "Sign in", "Register", "Recover", "Reset password", "Join team"];
export function pagesFor(me) {
  if (!me) return publicPages;
  const owner = me.role === "owner",
    seller = me.kind === "supplier",
    verified = me.status === "verified",
    buyer = me.kind === "buyer" && verified,
    ads = me.role === "ads",
    admin = me.role === "admin";
  return [
    "Discover",
    "Account security",
    ...(buyer || (seller && verified) ? ["Dashboard", "Notifications", "Requests", "Leads", "Orders"] : []),
    ...(seller ? ["Storefront"] : []),
    ...(owner && verified ? ["Membership", "Team"] : []),
    ...((owner && verified) || ads ? ["Campaigns"] : []),
    ...(admin ? ["Review", "Audit"] : []),
    ...registry.filter((page) => page.show(me)).map((page) => page.name),
  ];
}
const allPages = [
  ...publicPages,
  "Account security",
  "Dashboard",
  "Notifications",
  "Requests",
  "Leads",
  "Orders",
  "Storefront",
  "Membership",
  "Team",
  "Campaigns",
  "Review",
  "Audit",
  ...registry.map((page) => page.name),
];
const slug = (page) => page.toLowerCase().replaceAll(" ", "-");
const number = (value) => (/^[0-9]{1,9}$/.test(value) ? Number(value) : 0);
const keys = { Discover: ["q", "category", "store", "page"], Pipeline: ["deal"], Contacts: ["q"] };
// Feed cursors stay out of the URL, so a reload starts at the first records.
export function toHash(page, filter) {
  const query = new URLSearchParams();
  for (const key of keys[page] || []) if (filter[key]) query.set(key, filter[key]);
  return "#/" + slug(page) + (query.size ? "?" + query : "");
}
export function fromHash(hash) {
  const [path, search] = hash.replace(/^#\/?/, "").split(/\?(.*)/s);
  const query = new URLSearchParams(search);
  const page = allPages.find((name) => slug(name) === path) || "Discover";
  return {
    page,
    filter: {
      q: (query.get("q") || "").slice(0, 100),
      category: query.get("category") || "",
      store: number(query.get("store")),
      page: number(query.get("page")),
      ...(page === "Pipeline" && number(query.get("deal")) ? { deal: number(query.get("deal")) } : {}),
    },
  };
}
