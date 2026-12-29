import test from "node:test";
import assert from "node:assert/strict";
import { estimate, sampleQuotes } from "./calc.js";
import { pages, questions, solutions } from "./content.js";

test("the estimate follows its published formula and survives zero or invalid input", () => {
  const input = { budget: 10000, perInquiry: 500, qualified: 50, won: 20, orderValue: 25000, subscription: 1499 };
  assert.deepEqual(estimate(input), { inquiries: 20, leads: 10, orders: 2, revenue: 50000, cost: 11499, perOrder: 5749.5 });
  assert.equal(estimate({ ...input, perInquiry: 0 }).inquiries, 0);
  assert.equal(estimate({ ...input, won: 0 }).perOrder, null);
  assert.equal(estimate({ ...input, qualified: 900 }).leads, 20);
  assert.equal(estimate({ ...input, budget: NaN }).cost, 1499);
});
test("freight can change which sample quotation is cheapest", () => {
  const cheapest = (n) => sampleQuotes(n).toSorted((a, b) => a.total - b.total)[0].name;
  assert.equal(cheapest(1000), "Supplier B");
  assert.equal(cheapest(5000), "Supplier A");
});
test("pages have unique addresses, titles and descriptions", () => {
  for (const key of ["name", "path", "title", "description"]) assert.equal(new Set(pages.map((p) => p[key])).size, pages.length);
  assert.ok(pages.every((p) => p.title.length <= 65 && p.description.length <= 160 && /^\/([a-z]+\/)?$/.test(p.path)));
  assert.ok(questions.length >= 8 && solutions.length === 8);
});
