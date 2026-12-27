import test from "node:test";
import assert from "node:assert/strict";
import { fromHash, pagesFor, toHash } from "./route.js";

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
