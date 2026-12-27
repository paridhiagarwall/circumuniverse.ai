import test from "node:test";
import assert from "node:assert/strict";
import { currentName, firstPage, fromHash, pagesFor, toHash } from "./route.js";
import { readFileSync } from "node:fs";
import { measuredName, measuredPages } from "./workspace/measured.js";
import { readNotice } from "./workspace/shell/notices.js";
import { noFilter } from "./workspace/common.js";
import { creates, settled } from "./workspace/creates.js";
import { parseCsv, readContacts, toCsv } from "./workspace/crm/csv.js";

test("routes round trip, reject unknown values and respect roles", () => {
  const filter = { q: "boxes & tape", category: "SaaS", store: 3, page: 1 };
  assert.deepEqual(fromHash(toHash("Discover", filter)), { page: "Discover", filter });
  assert.equal(toHash("Account security", filter), "#/account-security");
  assert.equal(fromHash("#/account-security").page, "Account security");
  assert.deepEqual(fromHash(""), { page: "Discover", filter: { q: "", category: "", store: 0, page: 0 } });
  assert.equal(fromHash("#/nope?store=-1").page, "Discover");
  assert.equal(fromHash("#/discover?store=abc").filter.store, 0);
  assert.ok(!pagesFor(null).includes("Leads"));
  assert.ok(!pagesFor({ role: "buyer", kind: "buyer", status: "verified" }).includes("Storefront"));
  assert.ok(pagesFor({ role: "admin", kind: "platform", status: "verified" }).includes("Audit"));
});
test("the first name of the advertising page still opens it", () => {
  assert.equal(fromHash("#/campaigns").page, "Advertising");
  assert.equal(currentName("Campaigns"), "Advertising");
  assert.equal(currentName("Leads"), "Leads");
});
test("counted pages match the database, and an unknown page is not sent", () => {
  const sql = readFileSync(new URL("../backend/growth/028.sql", import.meta.url), "utf8");
  const names = sql.match(/function workspace_pages\(\).*?array\[([^\]]*)\]/s)[1];
  assert.deepEqual([...names.matchAll(/'([^']+)'/g)].map((m) => m[1]), measuredPages);
  assert.equal(measuredName("Advertising"), "Campaigns");
  assert.equal(measuredName("Sign in"), undefined);
});
test("a notice opens its own page first, and an unknown kind is safe", () => {
  const seller = { role: "owner", kind: "supplier", status: "verified" };
  assert.deepEqual(readNotice({ kind: "guidance", page: "Storefront" }, seller), { title: "Guidance", page: "Storefront", filter: noFilter });
  assert.deepEqual(readNotice({ kind: "guidance", page: "Campaigns" }, seller), { title: "Guidance", page: "Advertising", filter: noFilter });
  assert.deepEqual(readNotice({ kind: "message", page: "Compare" }, seller), { title: "New message", page: "Inbox", filter: noFilter });
  assert.deepEqual(readNotice({ kind: "order", target: "order:7" }, seller), { title: "Order", page: "Orders", filter: { ...noFilter, order: 7 } });
  assert.equal(readNotice({ kind: "order", target: "__proto__:7" }, seller).page, "Orders");
  for (const kind of ["request", "billing", "team", "campaign", "security", "verification"]) assert.notEqual(readNotice({ kind }, seller).title, "Update");
  assert.deepEqual(readNotice({ kind: "toString" }, seller), { title: "Update", page: "", filter: noFilter });
});
test("a paid plan from the pricing page stays in the registration link", () => {
  assert.equal(fromHash("#/register?plan=Pro").filter.plan, "Pro");
  assert.equal(toHash("Membership", { plan: "Scale" }), "#/membership?plan=Scale");
  for (const plan of ["Free", "Starter", "toString", ""]) assert.equal(fromHash("#/register?plan=" + plan).filter.plan, undefined);
});
test("people start on a page that their account has", () => {
  assert.equal(firstPage({ role: "owner", kind: "supplier", status: "pending" }), "Discover");
  assert.equal(firstPage({ role: "sales", kind: "supplier", status: "verified" }), "Dashboard");
  assert.equal(firstPage({ role: "ads", kind: "platform", status: "verified", permissions: ["ads.manage"] }), "Advertising");
});
test("a key is kept until the server settles the command, and reads send none", () => {
  for (const status of [401, 408, 429, 500, 503]) assert.equal(settled(status), false);
  for (const status of [200, 400, 403, 409]) assert.equal(settled(status), true);
  for (const read of ["state", "subscription", "subscription_preview", "crm_board", "ads_overview", "tickets_mine"]) assert.ok(!creates.has(read));
});
test("deal links keep only the deal", () => {
  assert.equal(toHash("Pipeline", { deal: 7, q: "x" }), "#/pipeline?deal=7");
  assert.equal(fromHash("#/pipeline?deal=7").filter.deal, 7);
  assert.equal(fromHash("#/pipeline?deal=x").filter.deal, undefined);
  assert.equal(fromHash("#/discover?deal=7").filter.deal, undefined);
  for (const [page, key] of [["Inbox", "thread"], ["Requests", "request"], ["Orders", "order"]]) assert.equal(fromHash(toHash(page, { [key]: 5 })).filter[key], 5);
  assert.equal(fromHash("#/procurement").page, "Requests");
});
test("contact files survive quotes, and exported cells never run as formulas", () => {
  assert.deepEqual(parseCsv('\uFEFFName,Company\r\n"Rao, ""Asha""","Line 1\nLine 2"\n\n'), [["Name", "Company"], ['Rao, "Asha"', "Line 1\nLine 2"]]);
  assert.match(readContacts("email\na@example.test").error, /name/);
  assert.ok(readContacts("").error && readContacts("name\n").error);
  const rows = [{ name: "=1+1", company: "@SUM(A1)", phone: "+91 98765 43210", tags: "-x,y" }, { name: ' =2"', company: null, phone: "", tags: "ok" }];
  const text = toCsv(["name", "company", "phone", "tags"], rows);
  assert.equal(text, "name,company,phone,tags\r\n'=1+1,'@SUM(A1),'+91 98765 43210,\"'-x,y\"\r\n\"' =2\"\"\",,,ok\r\n");
  assert.equal(readContacts(text).contacts[0].phone, "+91 98765 43210");
});
test("marketplace filters round trip, and bad values are dropped", () => {
  const filter = { q: "", category: "", store: 0, page: 0, city: "Pune", maxPrice: 500, maxMinimum: 20, stock: "in_stock", rating: 4, sort: "price" };
  assert.deepEqual(fromHash(toHash("Discover", filter)), { page: "Discover", filter });
  assert.deepEqual(fromHash("#/discover?maxPrice=-1&stock=lots&rating=9&sort=id&city=%20").filter, { q: "", category: "", store: 0, page: 0 });
});
