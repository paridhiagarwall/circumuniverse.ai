import { plans } from "../backend/growth/plans.js";
import { registry } from "./workspace/registry.js";
// Hash routes keep the page across reload and browser Back without server rewrites.
export const publicPages = ["Discover", "Sign in", "Register", "Confirm email", "Recover", "Reset password", "Join team"];
export const signInPages = publicPages.slice(1);
// Where a signed-in person starts, or lands when a page is closed to them.
export const firstPage = (me) =>
  ["Dashboard", "Overview", "Review", "Advertising"].find((page) => pagesFor(me).includes(page)) || "Discover";
export function pagesFor(me) {
  if (!me) return publicPages;
  const owner = me.role === "owner",
    seller = me.kind === "supplier",
    verified = me.status === "verified",
    buyer = me.kind === "buyer" && verified,
    admin = me.role === "admin";
  return [
    "Discover",
    "Account security",
    ...(buyer || (seller && verified) ? ["Dashboard", "Notifications", "Requests", "Leads", "Orders"] : []),
    ...(seller ? ["Storefront"] : []),
    ...(owner && verified ? ["Membership", "Team"] : []),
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
  "Review",
  "Audit",
  ...registry.map((page) => page.name),
];
// Older links and saved guidance still use the first name.
const renamed = { Campaigns: "Advertising", Procurement: "Requests" };
export const currentName = (page) => renamed[page] || page;
const slug = (page) => page.toLowerCase().replaceAll(" ", "-");
const number = (value) => (/^[0-9]{1,9}$/.test(value) ? Number(value) : 0);
const market = ["city", "maxPrice", "maxMinimum", "stock", "rating", "sort"];
const keys = {
  Register: ["plan"],
  Membership: ["plan"],
  Discover: ["q", "category", "store", "page", ...market],
  Pipeline: ["deal"],
  Contacts: ["q"],
  Inbox: ["thread"],
  Requests: ["request"],
  Orders: ["order"],
};
// Extra filters are present only when they hold an accepted value.
const accept = {
  city: (value) => value.trim().slice(0, 60),
  maxPrice: number,
  maxMinimum: number,
  stock: (value) => ["in_stock", "made_to_order", "out_of_stock"].includes(value) && value,
  rating: (value) => /^[1-5]$/.test(value) && Number(value),
  sort: (value) => ["price", "newest"].includes(value) && value,
  deal: number,
  thread: number,
  request: number,
  order: number,
  plan: (value) => Object.hasOwn(plans, value) && plans[value][0] > 0 && value,
};
function extras(page, query) {
  const names =
    page === "Discover" ? market : page === "Contacts" ? [] : keys[page] || [];
  return Object.fromEntries(names.map((name) => [name, accept[name](query.get(name) || "")]).filter(([, value]) => value));
}
// Feed cursors stay out of the URL, so a reload starts at the first records.
export function toHash(page, filter) {
  const query = new URLSearchParams();
  for (const key of keys[page] || []) if (filter[key]) query.set(key, filter[key]);
  return "#/" + slug(page) + (query.size ? "?" + query : "");
}
export function fromHash(hash) {
  const [path, search] = hash.replace(/^#\/?/, "").split(/\?(.*)/s);
  const query = new URLSearchParams(search);
  const page = currentName([...allPages, ...Object.keys(renamed)].find((name) => slug(name) === path) || "Discover");
  return {
    page,
    filter: {
      q: (query.get("q") || "").slice(0, 100),
      category: query.get("category") || "",
      store: number(query.get("store")),
      page: number(query.get("page")),
      ...extras(page, query),
    },
  };
}
