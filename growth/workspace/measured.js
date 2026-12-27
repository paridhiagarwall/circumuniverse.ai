// Pages that the server counts. It must match workspace_pages() in backend/growth/028.sql. A test compares them.
export const measuredPages = [
  "Discover",
  "Dashboard",
  "Notifications",
  "Requests",
  "Leads",
  "Orders",
  "Storefront",
  "Membership",
  "Team",
  "Campaigns",
  "Pipeline",
  "Contacts",
  "Tasks",
  "Products",
  "Compare",
  "Inbox",
  "Preferences",
  "Help",
  "Account security",
];
// The server knows the advertising page by its first name.
export const measuredName = (page) => measuredPages.find((name) => name === (page === "Advertising" ? "Campaigns" : page));
