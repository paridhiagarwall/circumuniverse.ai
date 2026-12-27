// Feature pages. route.js uses this list for navigation, so it holds no JSX.
// Each entry: name, menu group, and who sees it. The server checks permission again on every command.
const seller = (me) => me?.kind === "supplier" && me.status === "verified" && ["owner", "sales"].includes(me.role);
const buyer = (me) => me?.kind === "buyer" && me.status === "verified";
const can = (permission) => (me) => Boolean(me?.permissions?.includes(permission));
const customer = (me) => ["supplier", "buyer"].includes(me?.kind);
// Staff who can decide a request, or send one. See approvalKinds in backend/growth/console.js.
const approver = (me) => ["approvals.decide", "accounts.suspend", "staff.manage", "billing.decide", "ads.manage", "customers.read", "engage.write"].some((permission) => can(permission)(me));
export const registry = [
  { name: "Pipeline", group: "Sales", module: "crm", show: seller },
  { name: "Contacts", group: "Sales", module: "crm", show: seller },
  { name: "Tasks", group: "Sales", module: "crm", show: seller },
  { name: "Products", group: "Catalog", module: "catalog", show: seller },
  { name: "Procurement", group: "Buying", module: "procurement", show: buyer },
  { name: "Compare", group: "Buying", module: "catalog", show: buyer },
  { name: "Inbox", group: "Workspace", module: "inbox", show: (me) => seller(me) || buyer(me) },
  { name: "Preferences", group: "Account", module: "inbox", show: (me) => seller(me) || buyer(me) },
  { name: "Advertising", group: "Advertising", module: "advertising", show: (me) => (seller(me) && me.role === "owner") || can("ads.manage")(me) },
  { name: "Overview", group: "Platform", module: "console", show: can("overview.read") },
  { name: "Accounts", group: "Platform", module: "console", show: can("accounts.read") },
  { name: "Support desk", group: "Platform", module: "console", show: can("support.read") },
  { name: "Approvals", group: "Platform", module: "console", show: approver },
  { name: "Feature flags", group: "Platform", module: "console", show: can("flags.write") },
  { name: "Staff", group: "Platform", module: "console", show: can("staff.manage") },
  { name: "System health", group: "Platform", module: "console", show: can("jobs.read") },
  { name: "Customers", group: "Engagement", module: "engage", show: can("customers.read") },
  { name: "Segments", group: "Engagement", module: "engage", show: can("engage.read") },
  { name: "Journeys", group: "Engagement", module: "engage", show: can("engage.read") },
  { name: "Analytics", group: "Engagement", module: "engage", show: can("analytics.read") },
  { name: "Help", group: "Account", module: "console", show: customer },
];
