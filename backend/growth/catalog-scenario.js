import test from "node:test";
import assert from "node:assert/strict";
import { actor, admin, all, one, randomUUID } from "./client-fixture.js";
import { batches, parseCsv, readProducts, toCsv } from "../../growth/workspace/catalog/csv.js";
test.after(() => admin.end());
const tag = () => randomUUID().slice(0, 8);
const item = (over = {}) => ({ title: "Carton " + randomUUID(), category: "Physical", details: "5 ply", price: 100, minimum: 10, ...over });
const upgrade = (org, plan = "Pro") => one("update organizations set plan=$2,ends=now()+interval '1 month' where id=$1", org, plan);
const list = async (who, body = {}) => (await who.api("catalog_list", body)).products;
const find = async (who, id) => (await list(who)).find((p) => p.id === id);
// Runs one statement as the API's database role with a real session. Row security reads the caller from it.
async function asRuntime(who, sql, ...args) {
  const db = await admin.connect(), digest = randomUUID();
  try {
    await db.query("begin");
    await db.query("insert into sessions(digest,member) values($1,$2)", [digest, who.id]);
    await db.query("select set_config('growth.digest',$1,true)", [digest]);
    await db.query("set local role growth_runtime");
    return await db.query(sql, args);
  } finally {
    await db.query("rollback");
    db.release();
  }
}

test("product catalog", async (t) => {
  const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org), rival = await actor("supplier"), buyer = await actor("buyer");
  const pending = await actor("buyer"), staff = await actor("platform", "admin");
  await one("update organizations set status='pending' where id=$1", pending.org);
  await upgrade(seller.org);
  const { id } = await seller.api("list", item());
  const detail = {
    sku: "BOX-1", lead_days: 7, stock: "in_stock", attributes: [{ name: "Ply", value: "5" }],
    tiers: [{ minimum: 10, price: 100 }, { minimum: 100, price: 90 }, { minimum: 500, price: 90 }],
    variants: [{ label: "Small", sku: "BOX-1-S", price: 80 }, { label: "Large", sku: "BOX-1-L" }],
  };

  await t.test("detail is versioned and public after publishing", async () => {
    assert.equal((await find(seller, id)).version, 0);
    assert.deepEqual(await seller.api("catalog_save", { id, version: 0, ...detail }), { id, version: 1 });
    await sales.api("catalog_save", { id, version: 0, ...detail }, 409);
    assert.equal((await sales.api("catalog_save", { id, version: 1, ...detail, lead_days: 9 })).version, 2);
    await seller.api("catalog_save", { id, version: 1, ...detail }, 409);
    const { product } = await buyer.api("catalog_product", { id });
    assert.deepEqual([product.sku, product.lead_days, product.stock, product.attributes, product.tiers, product.variants], ["BOX-1", 9, "in_stock", detail.attributes, detail.tiers, detail.variants]);
    for (const key of ["version", "held", "org_status", "live"]) assert.equal(key in product, false);
  });

  await t.test("detail rules are enforced by the API and by the database", async () => {
    const save = (over, status = 400) => seller.api("catalog_save", { id, version: 2, ...detail, ...over }, status);
    const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
    await save({ sku: "=cmd" });
    await save({ lead_days: 366 });
    await save({ stock: "maybe" });
    await save({ attributes: many(13, (i) => ({ name: "n" + i, value: "v" })) });
    await save({ attributes: [{ name: "Ply", value: "5" }, { name: "ply", value: "3" }] });
    await save({ tiers: many(6, (i) => ({ minimum: 10 + i, price: 50 })) });
    await save({ tiers: [{ minimum: 100, price: 90 }, { minimum: 50, price: 80 }] });
    await save({ tiers: [{ minimum: 100, price: 90 }, { minimum: 200, price: 95 }] });
    await save({ variants: many(21, (i) => ({ label: "v" + i, sku: "v" + i })) });
    await save({ variants: [{ label: "No SKU" }] });
    await save({ variants: [{ label: "A", sku: "x" }, { label: "B", sku: "X" }] });
    await save({ tiers: [{ minimum: 5, price: 90 }] }, 409);
    await save({ tiers: [{ minimum: 10, price: 101 }] }, 409);
    await save({ variants: [{ label: "Same", sku: "box-1" }] }, 409);
    await save({ billing_unit: "month" }, 409);
    await save({ demo: true }, 409);
    const bad = {
      sku: ["'=x'"], lead_days: ["-1"], stock: ["'maybe'"],
      attributes: ["'{}'", "'[1]'", "'[{\"name\":\"a\"}]'", "'[{\"name\":\"a\",\"value\":\"b\",\"c\":1}]'", `'${JSON.stringify(many(13, (i) => ({ name: "n" + i, value: "v" })))}'`],
      tiers: ["'[{\"minimum\":20,\"price\":9},{\"minimum\":10,\"price\":8}]'", "'[{\"minimum\":20,\"price\":8},{\"minimum\":30,\"price\":9}]'", "'[{\"minimum\":20.5,\"price\":8}]'", "'[{\"minimum\":\"20\",\"price\":8}]'", "'[{\"minimum\":20}]'"],
      variants: ["'[{\"label\":\"a\"}]'", "'[{\"label\":\"a\",\"sku\":\"x\"},{\"label\":\"b\",\"sku\":\"X\"}]'", "'[{\"label\":\"a\",\"sku\":\"x\",\"price\":0}]'"],
      billing_unit: ["'week'", "'month'"], demo: ["true"],
    };
    for (const [column, values] of Object.entries(bad))
      for (const value of values)
        await assert.rejects(asRuntime(seller, `update listing_details set ${column}=${value} where listing=$1`, id), { code: "23514" }, column + " " + value);
  });

  await t.test("a SKU is unique among live listings of one organization", async () => {
    const other = await seller.api("list", item()), theirs = await rival.api("list", item());
    await seller.api("catalog_save", { id: other.id, version: 0, sku: "box-1" }, 409);
    await rival.api("catalog_save", { id: theirs.id, version: 0, sku: "BOX-1" });
    await seller.api("catalog_save", { id: other.id, version: 0, sku: "GONE-1" });
    await seller.api("remove_listing", { id: other.id });
    const next = await seller.api("list", item());
    await seller.api("catalog_save", { id: next.id, version: 0, sku: "GONE-1" });
    await seller.api("catalog_save", { id: other.id, version: 1, sku: "ANY" }, 404);
    await seller.api("remove_listing", { id: next.id });
  });

  await t.test("subscription detail follows the category", async () => {
    const saas = await seller.api("list", item({ category: "SaaS", minimum: 1 }));
    await seller.api("catalog_save", { id: saas.id, version: 0, billing_unit: "week" }, 400);
    await seller.api("catalog_save", { id: saas.id, version: 0, billing_unit: "month", demo: true });
    assert.deepEqual((({ billing_unit, demo }) => [billing_unit, demo])((await buyer.api("catalog_product", { id: saas.id })).product), ["month", true]);
    await seller.api("edit_listing", { id: saas.id, ...item({ minimum: 1 }) });
    assert.deepEqual((({ billing_unit, demo }) => [billing_unit, demo])(await find(seller, saas.id)), [null, false]);
    await seller.api("remove_listing", { id: saas.id });
  });

  await t.test("a tier above a reduced price is not offered", async () => {
    const own = await find(seller, id);
    const { version } = await one("select version from listings where id=$1", id);
    await seller.api("edit_listing", { id, title: own.title, category: own.category, details: own.details, price: 95, minimum: 10, version });
    await seller.api("edit_listing", { id, title: own.title, category: own.category, details: "Old text", price: 95, minimum: 10, version }, 409);
    assert.deepEqual((await buyer.api("catalog_product", { id })).product.tiers.map((x) => x.minimum), [100, 500]);
    assert.equal((await find(seller, id)).tiers.length, 3);
    await seller.api("edit_listing", { id, title: own.title, category: own.category, details: own.details, price: 100, minimum: 10 });
  });

  await t.test("a rival supplier and a buyer can neither read drafts nor write", async () => {
    const draft = await seller.api("list", item({ title: "Draft " + tag() }));
    await seller.api("catalog_save", { id: draft.id, version: 0, sku: "DRAFT-1" });
    await seller.api("catalog_archive", { id: draft.id });
    assert.equal((await list(rival)).some((p) => [id, draft.id].includes(p.id)), false);
    assert.equal((await rival.api("catalog_export", {})).products.some((p) => p.sku === "DRAFT-1"), false);
    await rival.api("catalog_product", { id: draft.id }, 404);
    await rival.api("catalog_save", { id, version: 2, ...detail }, 404);
    await rival.api("catalog_archive", { id }, 409);
    await rival.api("catalog_restore", { id: draft.id }, 409);
    assert.ok((await asRuntime(seller, "select 1 from listing_details where org=$1", seller.org)).rowCount);
    assert.ok((await asRuntime(buyer, "select 1 from catalog_details where id=$1", id)).rowCount);
    assert.equal((await asRuntime(rival, "select 1 from listing_details where org=$1", seller.org)).rowCount, 0);
    assert.equal((await asRuntime(rival, "update listing_details set lead_days=1 where org=$1", seller.org)).rowCount, 0);
    await assert.rejects(asRuntime(rival, "insert into listing_details(listing,org) values($1,$2)", draft.id, seller.org), { code: "42501" });
    assert.equal((await asRuntime(buyer, "select 1 from listing_details")).rowCount, 0);
    assert.equal((await asRuntime(buyer, "select 1 from catalog_details where id=$1", draft.id)).rowCount, 0);
    for (const who of [buyer, pending, staff])
      for (const [action, body] of [["catalog_list", {}], ["catalog_save", { id, version: 2 }], ["catalog_archive", { id }], ["catalog_restore", { id }], ["catalog_import", { rows: [item()] }], ["catalog_export", {}]])
        await who.api(action, body, 403);
    for (const who of [seller, pending, staff])
      for (const [action, body] of [["catalog_compare", { ids: [id, draft.id] }], ["save_product", { id }], ["unsave_product", { id }], ["saved_products", {}]])
        await who.api(action, body, 403);
    assert.equal((await one("select has_table_privilege('growth_runtime','growth.listing_details','DELETE') d")).d, false);
  });

  await t.test("archive and restore respect the plan limit and staff decisions", async () => {
    const small = await actor("supplier"), a = await small.api("list", item()), b = await small.api("list", item());
    await small.api("catalog_archive", { id: a.id });
    await small.api("catalog_archive", { id: a.id }, 409);
    await buyer.api("catalog_product", { id: a.id }, 404);
    const c = await small.api("list", item());
    await small.api("catalog_restore", { id: a.id }, 409);
    await small.api("catalog_archive", { id: c.id });
    await small.api("catalog_restore", { id: a.id });
    await buyer.api("catalog_product", { id: a.id });
    await staff.api("moderate", { id: b.id, reason: "Fixture moderation" });
    assert.deepEqual((await list(small, { status: "held" })).map((p) => p.id), [b.id]);
    assert.match((await small.api("catalog_restore", { id: b.id }, 409)).error, /staff hid/);
    assert.deepEqual((await list(small, { status: "archived" })).map((p) => p.id), [c.id]);
    await upgrade(small.org);
    await small.api("catalog_restore", { id: c.id });
    // A product is hidden, so staff look at the next new one first.
    const next = await small.api("list", item());
    assert.equal(next.held, true);
    await staff.api("listing_show", { id: next.id });
    await one("update organizations set plan='Free',ends=null where id=$1", small.org);
    assert.deepEqual([(await list(small, { status: "over_limit" })).length, (await list(small, { status: "live" })).length], [1, 2]);
    assert.equal((await one("select count(*)::int n from listings where org=$1", small.org)).n, 4);
  });

  await t.test("list searches, filters and pages", async () => {
    const big = await actor("supplier");
    await upgrade(big.org, "Scale");
    const rows = Array.from({ length: 25 }, (_, i) => item({ sku: "P-" + i }));
    assert.equal((await big.api("catalog_import", { rows })).added, 25);
    const first = await big.api("catalog_list", {}), second = await big.api("catalog_list", { page: 1 });
    assert.deepEqual([first.products.length, first.more, second.products.length, second.more, first.live, first.limit], [20, true, 5, false, 25, 100]);
    assert.equal(new Set([...first.products, ...second.products].map((p) => p.id)).size, 25);
    assert.deepEqual((await list(big, { q: "p-24" })).map((p) => p.sku), ["P-24"]);
    assert.deepEqual((await list(seller, { q: "box-1-l" })).map((p) => p.id), [id]);
  });

  await t.test("import reports each row and respects the plan", async () => {
    const shop = await actor("supplier"), same = item({ sku: "S-1", stock: "In stock", lead_days: "3" });
    assert.deepEqual(await shop.api("catalog_import", { rows: [same] }), { added: 1, updated: 0, invalid: [] });
    const { id: known } = await find(shop, (await list(shop))[0].id);
    await shop.api("catalog_save", { id: known, version: 1, sku: "S-1", stock: "in_stock", lead_days: 3, tiers: [{ minimum: 20, price: 60 }] });
    const report = await shop.api("catalog_import", { rows: [
      { ...same, sku: "s-1", title: "New title " + tag(), price: "80", stock: "", lead_days: undefined },
      { ...same, sku: "S-1", title: "Repeat" },
      item({ title: " " }), item({ price: "1,499" }), item({ category: "Payments" }), item({ billing_unit: "month" }), null,
      item({ category: "saas", billing_unit: "Per month", minimum: 1 }),
      item(),
    ] });
    assert.deepEqual([report.added, report.updated, report.invalid.map((r) => r.row)], [1, 1, [2, 3, 4, 5, 6, 7, 9]]);
    assert.match(report.invalid[0].reason, /already in row 1/);
    assert.match(report.invalid.at(-1).reason, /Listing limit/);
    const updated = await find(shop, known);
    assert.deepEqual([updated.price, updated.stock, updated.lead_days, updated.sku, updated.tiers.length], [80, "in_stock", 3, "S-1", 1]);
    // The database refuses this row after the listing changed, so the savepoint must undo both writes.
    const clash = await shop.api("catalog_import", { rows: [{ ...same, title: "Cheap", price: 50 }] });
    assert.match(clash.invalid[0].reason, /Price tiers/);
    assert.deepEqual([(await find(shop, known)).price, (await find(shop, known)).title], [80, updated.title]);
    await upgrade(shop.org);
    const twice = await shop.api("catalog_import", { rows: [item({ title: updated.title }), item()] });
    assert.deepEqual([twice.added, twice.invalid], [1, [{ row: 1, reason: "Another product has this title" }]]);
    await shop.api("catalog_import", { rows: [] }, 400);
    await shop.api("catalog_import", { rows: Array(201).fill({}) }, 400);
    await one("update organizations set bio=null where id=$1", shop.org);
    await shop.api("catalog_import", { rows: [item()] }, 403);
    assert.equal((await all("select 1 from events where org=$1 and action='product_published'", shop.org)).length, 3);
  });

  await t.test("CSV survives a round trip and neutralises formulas", async () => {
    assert.deepEqual(parseCsv('\uFEFFa,"b ""x"", y"\r\n"two\nlines",\n'), [["a", 'b "x", y'], ["two\nlines", ""]]);
    assert.throws(() => parseCsv('"open'), /not closed/);
    assert.equal(toCsv(["h"], [["=1+1"], ["+1"], ["-1"], ["@x"], ["ok"]]), "h\r\n'=1+1\r\n'+1\r\n'-1\r\n'@x\r\nok\r\n");
    assert.throws(() => readProducts("title,price\nA,1"), /category, details, minimum/);
    const [row] = readProducts(toCsv(["Title", "category", "details", "price", "minimum"], [["=A", "Physical", "x,y", 5, 1]]));
    assert.deepEqual(row, { line: 2, values: { title: "=A", category: "Physical", details: "x,y", price: "5", minimum: "1" } });
    const products = Array.from({ length: 200 }, (_, i) => ({ line: i + 2, values: item({ details: "ह".repeat(300) }) }));
    const groups = batches(products);
    assert.deepEqual(groups.flat(), products);
    assert.ok(groups.every((g) => Buffer.byteLength(JSON.stringify({ rows: g.map((p) => p.values) })) < 12000));
    const { products: exported } = await seller.api("catalog_export", {});
    assert.deepEqual([exported.find((p) => p.sku === "BOX-1").lead_days, exported.some((p) => p.sku === "DRAFT-1")], [9, true]);
  });

  await t.test("buyers save and compare published products only", async () => {
    const second = await seller.api("list", item()), third = await rival.api("list", item());
    for (const p of [id, second.id, third.id]) await buyer.api("save_product", { id: p });
    await buyer.api("save_product", { id });
    await buyer.api("save_product", { id: 2147483647 }, 404);
    assert.equal((await buyer.api("saved_products", {})).products.length, 3);
    assert.deepEqual((await (await actor("buyer")).api("saved_products", {})).products, []);
    const { products, missing } = await buyer.api("catalog_compare", { ids: [third.id, id] });
    assert.deepEqual([products.map((p) => p.id), missing], [[third.id, id], []]);
    assert.equal("version" in products[0], false);
    for (const ids of [[id], [id, id], [id, "2"], [1, 2, 3, 4, 5], "12"]) await buyer.api("catalog_compare", { ids }, 400);
    await seller.api("catalog_archive", { id: second.id });
    const after = await buyer.api("catalog_compare", { ids: [id, second.id] });
    assert.deepEqual([after.products.map((p) => p.id), after.missing], [[id], [second.id]]);
    const saved = await buyer.api("saved_products", {});
    assert.deepEqual([saved.products.some((p) => p.id === second.id), saved.unavailable], [false, 1]);
    await buyer.api("save_product", { id: second.id }, 404);
    await assert.rejects(asRuntime(await actor("buyer"), "insert into saved_products(org,listing) values($1,$2)", buyer.org, id), { code: "42501" });
    await buyer.api("unsave_product", { id });
    assert.equal((await buyer.api("saved_products", {})).products.some((p) => p.id === id), false);
  });

  await t.test("marketplace filters and sorting", async () => {
    const word = "Zeta" + tag(), shop = await actor("supplier"), other = await actor("supplier");
    await one("update organizations set city='Surat' where id=$1", other.org);
    const cheap = await shop.api("list", item({ title: word + " a", price: 50, minimum: 100 }));
    const dear = await shop.api("list", item({ title: word + " b", price: 500, minimum: 5 }));
    const far = await other.api("list", item({ title: word + " c", price: 200, minimum: 5 }));
    await shop.api("catalog_save", { id: dear.id, version: 0, stock: "made_to_order", lead_days: 4 });
    const ids = async (query = "") => (await buyer.api("state?q=" + word + query)).listings.map((l) => l.id);
    assert.deepEqual(await ids(), [far.id, dear.id, cheap.id]);
    assert.deepEqual(await ids("&city=surat"), [far.id]);
    assert.deepEqual(await ids("&maxPrice=200"), [far.id, cheap.id]);
    assert.deepEqual(await ids("&maxMinimum=5"), [far.id, dear.id]);
    assert.deepEqual(await ids("&stock=made_to_order"), [dear.id]);
    assert.deepEqual(await ids("&sort=price"), [cheap.id, far.id, dear.id]);
    assert.deepEqual(await ids("&sort=newest"), [far.id, dear.id, cheap.id]);
    assert.deepEqual(await ids("&sort=toString&stock=x&rating=9&maxPrice=-1&maxMinimum=1e3&city="), [far.id, dear.id, cheap.id]);
    assert.deepEqual(await ids("&rating=4"), []);
    const rfq = await buyer.api("rfq", { title: "Rated " + word, qty: 1 }), quote = await other.api("quote", { request: rfq.id, total: 5, terms: "Now", days: 5 });
    const order = await buyer.api("accept", { id: quote.id });
    await other.api("order_confirm", { id: order.id });
    await other.api("order_dispatch", { id: order.id });
    await buyer.api("order_deliver", { id: order.id });
    await buyer.api("rate", { id: order.id, stars: 4 });
    assert.deepEqual([await ids("&rating=4"), await ids("&rating=5")], [[far.id], []]);
    // A running campaign leads the default order and keeps its label. An explicit price sort is strict.
    await one("insert into campaigns(org,listing,objective,audience,days,budget,status,started) values($1,$2,'x','x',5,5,'active',now())", shop.org, cheap.id);
    const { listings } = await buyer.api("state?q=" + word);
    assert.deepEqual([listings[0].id, listings[0].sponsored, listings[1].sponsored], [cheap.id, true, false]);
    const [top] = (await buyer.api("state?q=" + word + "&sort=price")).listings;
    assert.deepEqual([top.id, top.sponsored], [cheap.id, true]);
  });

  await t.test("the migration can run again without changing holds", async () => {
    const before = await all("select id,held from listings order by id");
    const { execFileSync } = await import("node:child_process");
    execFileSync("psql", ["-Xq", "-v", "ON_ERROR_STOP=1", "-f", new URL("026.sql", import.meta.url).pathname], { stdio: ["ignore", "ignore", "pipe"] });
    assert.deepEqual(await all("select id,held from listings order by id"), before);
  });
});
