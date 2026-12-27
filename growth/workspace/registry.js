// Feature pages. route.js uses this list for navigation, so it holds no JSX.
// Each entry: name, menu group, and who sees it. The server checks permission again on every command.
const seller = (me) => me?.kind === "supplier" && me.status === "verified" && ["owner", "sales"].includes(me.role);
const buyer = (me) => me?.kind === "buyer" && me.status === "verified";
const can = (permission) => (me) => Boolean(me?.permissions?.includes(permission));
export const registry = [
  { name: "Pipeline", group: "Sales", module: "crm", show: seller },
  { name: "Contacts", group: "Sales", module: "crm", show: seller },
  { name: "Tasks", group: "Sales", module: "crm", show: seller },
  { name: "Products", group: "Catalog", module: "catalog", show: seller },
  { name: "Compare", group: "Buying", module: "catalog", show: buyer },
  { name: "Overview", group: "Platform", module: "console", show: can("overview.read") },
  { name: "Accounts", group: "Platform", module: "console", show: can("accounts.read") },
  { name: "Support desk", group: "Platform", module: "console", show: can("support.read") },
  { name: "Approvals", group: "Platform", module: "console", show: can("approvals.decide") },
  { name: "Feature flags", group: "Platform", module: "console", show: can("flags.write") },
  { name: "Staff", group: "Platform", module: "console", show: can("staff.manage") },
  { name: "System health", group: "Platform", module: "console", show: can("jobs.read") },
  { name: "Customers", group: "Engagement", module: "engage", show: can("customers.read") },
  { name: "Segments", group: "Engagement", module: "engage", show: can("engage.read") },
  { name: "Journeys", group: "Engagement", module: "engage", show: can("engage.read") },
  { name: "Analytics", group: "Engagement", module: "engage", show: can("analytics.read") },
  { name: "Help", group: "Account", module: "console", show: (me) => seller(me) || buyer(me) },
];
