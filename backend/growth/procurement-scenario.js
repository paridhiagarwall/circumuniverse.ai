import test from "node:test";
import assert from "node:assert/strict";
import { actor, admin, all, one, randomUUID } from "./client-fixture.js";
test.after(() => admin.end());
const later = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
// Runs one statement as the request role, with the session of this person.
async function asRuntime(who, sql, ...args) {
  const db = await admin.connect();
  try {
    await db.query("begin");
    await db.query("insert into sessions(digest,member) values($1,$2)", ["probe" + who.id, who.id]);
    await db.query("set local role growth_runtime");
    await db.query("select set_config('growth.digest',$1,true)", ["probe" + who.id]);
    return (await db.query(sql, args)).rows;
  } finally {
    await db.query("rollback");
    db.release();
  }
}
const refused = (who, sql, ...args) => assert.rejects(asRuntime(who, sql, ...args), (e) => ["42501", "23514"].includes(e.code), sql);

test("procurement", async (t) => {
  const buyer = await actor("buyer"), stranger = await actor("buyer"), a = await actor("supplier"), sales = await actor("supplier", "sales", a.org), b = await actor("supplier"), c = await actor("supplier");
  const word = "flange" + randomUUID().slice(0, 6).replace(/\d/g, "x");
  const item = await a.api("list", { title: "Steel " + word, category: "Physical", details: "Forged", price: 10, minimum: 5 });
  const big = await b.api("list", { title: "Large " + word, category: "Physical", details: "Cast", price: 10, minimum: 5000 });
  const base = { title: "Need " + word + " rings", qty: 100, category: "Physical", city: "pune", needed: later(20), specs: [{ name: "Bore", value: "20 mm" }], notes: "Pack in tens" };
  const offer = (request, total, extra) => ({ request, total, terms: "Net 30", days: 7, ...extra });
  const detail = (who, id, status) => who.api("rfq_detail", { id }, status);
  const deal = (org, quote) => one("select stage,lost_reason from deals where org=$1 and quote=$2", org, quote);
  const notes = (org) => all("select kind,body,target from notifications where org=$1 order by id desc", org);

  await t.test("a request keeps its specification and refuses bad input", async () => {
    for (const bad of [{ needed: "2020-01-01" }, { needed: "2030-02-31" }, { category: "Food" }, { city: "x".repeat(61) }, { specs: [{ name: "Bore", value: "1" }, { name: "bore", value: "2" }] },
      { specs: Array.from({ length: 11 }, (_, i) => ({ name: "n" + i, value: "v" })) }, { specs: [{ name: "Bore" }] }, { suppliers: ["1"] }])
      await buyer.api("rfq", { ...base, ...bad }, 400);
    await buyer.api("rfq", { ...base, suppliers: [stranger.org] }, 409);
    await buyer.api("rfq", { ...base, listing: 2147483647 }, 409);
    await a.api("rfq", base, 403);
    assert.equal((await one("select count(*)::int n from requests where buyer=$1", buyer.org)).n, 0);
    const { id } = await buyer.api("rfq", base);
    const { request } = await detail(buyer, id);
    assert.deepEqual([request.category, request.city, request.needed, request.specs, request.notes, request.revision], ["Physical", "pune", base.needed, base.specs, base.notes, 1]);
    await detail(stranger, id, 404);
    assert.equal((await detail(c, id)).quotes.length, 0);
    await buyer.api("rfq_cancel", { id, reason: "Test" });
    await detail(c, id, 404);
  });

  await t.test("matching gives reasons, and invitations have a limit", async () => {
    const { id } = await buyer.api("rfq", { ...base, listing: item.id });
    const { matches } = await buyer.api("rfq_matches", { id });
    const first = matches.find((m) => m.supplier === a.org), second = matches.find((m) => m.supplier === b.org);
    assert.deepEqual([first.reasons, first.invited, first.listing], [["words", "category", "minimum", "city"], true, item.id]);
    assert.deepEqual([second.reasons, second.invited], [["words", "category", "city"], false]);
    assert.ok(matches.indexOf(first) < matches.indexOf(second));
    assert.deepEqual(Object.keys(first).sort(), ["city", "invited", "listing", "name", "rating", "ratings", "reasons", "supplier", "title"]);
    assert.ok(!matches.some((m) => m.supplier === c.org));
    await stranger.api("rfq_matches", { id }, 404);
    await a.api("rfq_matches", { id }, 403);
    await stranger.api("rfq_invite", { id, suppliers: [c.org] }, 404);
    assert.deepEqual((await notes(a.org)).filter((n) => n.target === "request:" + id).map((n) => n.body), ["A buyer invites you to quote."]);
    assert.equal((await buyer.api("rfq_invite", { id, suppliers: [a.org, c.org] })).added, 1);
    const more = await all("insert into organizations(name,city,kind,status) select $1||n,'Pune','supplier','verified' from generate_series(1,9) n returning id", "Extra " + randomUUID());
    await buyer.api("rfq_invite", { id, suppliers: more.map((o) => o.id) }, 409);
    assert.equal((await detail(buyer, id)).invites.length, 2);
    // A supplier sees its own invitation, never the list.
    assert.deepEqual((await detail(c, id)).invites.map((i) => i.supplier), [c.org]);
    const open = (await a.api("rfq_open", { matching: true })).requests.find((r) => r.id === id);
    assert.deepEqual([open.invited, open.product, open.reasons.includes("words")], [true, "Steel " + word, true]);
    await buyer.api("rfq_open", {}, 403);
    await c.api("quote_decline", { request: id, reason: "No capacity" });
    assert.equal((await detail(buyer, id)).invites.find((i) => i.supplier === c.org).reason, "No capacity");
    assert.equal((await detail(a, id)).invites.some((i) => i.supplier === c.org), false);
    assert.equal((await notes(buyer.org))[0].body.endsWith("will not quote."), true);
    assert.ok(!(await c.api("rfq_open", {})).requests.some((r) => r.id === id));
    await buyer.api("quote_decline", { request: id }, 403);
    await a.api("quote", offer(id, 900));
    await a.api("quote_decline", { request: id }, 409);
    // A later quotation replaces the refusal.
    await c.api("quote", offer(id, 950));
    assert.equal((await one("select count(*)::int n from request_declines where request=$1", id)).n, 0);
    await buyer.api("rfq_cancel", { id, reason: "Test" });
  });

  let request, quoteA, quoteB;
  await t.test("an edit after a quotation makes a revision that suppliers must answer", async () => {
    request = (await buyer.api("rfq", base)).id;
    await buyer.api("rfq_edit", { ...base, id: request, qty: 120, version: 1 });
    await buyer.api("rfq_edit", { ...base, id: request, qty: 130, version: 1 }, 409);
    await a.api("quote", offer(request, 1000, { version: 1 }), 409);
    quoteA = (await a.api("quote", offer(request, 1000, { version: 2, lead_days: 9, minimum: 50, note: "Ex works", freight: 100 }))).id;
    quoteB = (await b.api("quote", offer(request, 1100))).id;
    await a.api("quote", offer(request, 1000), 409);
    await a.api("quote", offer(request, 1000, { lead_days: 400 }), 400);
    await stranger.api("rfq_edit", { ...base, id: request, version: 2 }, 409);
    await a.api("rfq_edit", { ...base, id: request, version: 2 }, 403);
    const edited = await buyer.api("rfq_edit", { ...base, id: request, qty: 200, version: 2 });
    assert.deepEqual([edited.revision, edited.version], [2, 3]);
    assert.deepEqual((await detail(buyer, request)).revisions.map((r) => [r.revision, r.qty]), [[1, 120]]);
    assert.equal((await detail(a, request)).revisions.length, 1);
    assert.match((await notes(a.org))[0].body, /changed this request/);
    const refusal = await buyer.api("accept", { id: quoteA, revision: 1 }, 409);
    assert.match(refusal.error, /confirm or revise/);
    assert.equal((await detail(buyer, request)).request.status, "open");
    await a.api("quote_confirm", { request, request_revision: 1 }, 409);
    await c.api("quote_confirm", { request, request_revision: 2 }, 409);
    await buyer.api("quote_confirm", { request, request_revision: 2 }, 403);
    await sales.api("quote_confirm", { request, request_revision: 2 });
    await a.api("quote_confirm", { request, request_revision: 2 }, 409);
    assert.match((await notes(buyer.org))[0].body, /confirmed the quotation/);
    // More time is not a new text, so nobody has to answer again.
    const longer = await buyer.api("rfq_edit", { ...base, id: request, qty: 200, version: 3, days: 60 });
    assert.deepEqual([longer.revision, longer.version], [2, 4]);
  });

  await t.test("a rejected quotation can come back once", async () => {
    const reject = (who, id, revision, status) => who.api("quote_reject", { id, revision, reason: "Too expensive" }, status);
    await reject(stranger, quoteB, 1, 403);
    await reject(a, quoteB, 1, 403);
    await reject(buyer, quoteB, 2, 409);
    await buyer.api("quote_reject", { id: quoteB, revision: 1 }, 400);
    await reject(buyer, quoteB, 1);
    assert.deepEqual(await deal(b.org, quoteB), { stage: "lost", lost_reason: "Buyer rejected the quotation: Too expensive" });
    await buyer.api("accept", { id: quoteB }, 409);
    await b.api("revise_quote", offer(request, 1050));
    assert.equal((await deal(b.org, quoteB)).stage, "negotiation");
    await b.api("revise_quote", offer(request, 1040), 409);
    await reject(buyer, quoteB, 2);
    await b.api("revise_quote", offer(request, 1030), 409);
    // A changed request starts a new round.
    await buyer.api("rfq_edit", { ...base, id: request, qty: 210, version: 4 });
    await b.api("revise_quote", offer(request, 1020));
    await a.api("revise_quote", offer(request, 990, { lead_days: 8, freight: 90 }));
    const { quotes, history } = await detail(buyer, request);
    assert.deepEqual(quotes.map((q) => [q.supplier, q.total, q.revision, q.request_revision]), [[a.org, 990, 2, 3], [b.org, 1020, 3, 3]]);
    assert.deepEqual(history.filter((h) => h.quote === quoteA).map((h) => [h.total, h.lead_days]), [[1000, 9]]);
    const own = await detail(b, request);
    assert.deepEqual([own.quotes.map((q) => q.supplier), own.history.every((h) => h.quote === quoteB)], [[b.org], true]);
  });

  let order;
  await t.test("two acceptances at the same moment create one order with fixed terms", async () => {
    await buyer.api("accept", { id: quoteA, revision: 1 }, 409);
    await stranger.api("accept", { id: quoteA, revision: 2 }, 403);
    const tries = await Promise.allSettled([[quoteA, 2], [quoteA, 2], [quoteB, 3]].map(([id, revision]) => buyer.api("accept", { id, revision })));
    assert.equal(tries.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal((await one("select count(*)::int n from orders where request=$1", request)).n, 1);
    order = (await one("select id from orders where request=$1", request)).id;
    const winner = (await one("select supplier from quotes q join orders p on p.quote=q.id where p.id=$1", order)).supplier;
    assert.ok([a.org, b.org].includes(winner));
  });

  await t.test("the accepted terms cannot change", async () => {
    // A fresh order, so the winner is known.
    const { id } = await buyer.api("rfq", base);
    const q = await a.api("quote", offer(id, 700, { freight: 70, lead_days: 6, minimum: 20, note: "Pallets" })), rival = await b.api("quote", offer(id, 800));
    order = (await buyer.api("accept", { id: q.id })).id;
    const { terms, history } = await buyer.api("order_detail", { id: order });
    const names = await one("select (select name from organizations where id=$1) buyer,(select name from organizations where id=$2) supplier", buyer.org, a.org);
    assert.deepEqual([terms.title, terms.quantity, terms.total, terms.freight, terms.terms, terms.lead_days, terms.revision, terms.buyer_name, terms.supplier_name, terms.specs, terms.needed],
      [base.title, 100, 700, 70, "Net 30", 6, 1, names.buyer, names.supplier, base.specs, base.needed]);
    assert.deepEqual([history[0].action, history[0].person], ["placed", buyer.email]);
    assert.deepEqual([await deal(a.org, q.id), await deal(b.org, rival.id)], [{ stage: "won", lost_reason: null }, { stage: "lost", lost_reason: "Buyer accepted another quotation" }]);
    for (const who of [a, buyer]) {
      await refused(who, "update order_terms set total=1 where order_id=$1", order);
      await refused(who, "delete from order_terms where order_id=$1", order);
      await refused(who, "insert into order_history(order_id,org,action) values($1,$2,'closed')", order, who.org);
      await refused(who, "update orders set status='closed' where id=$1", order);
      await refused(who, "select record_terms($1)", order);
    }
    await refused(a, "update quotes set total=1,revision=revision+1 where id=$1", q.id);
    await refused(a, "update quotes set status='accepted' where id=$1", q.id);
    // Even the owner of the tables is stopped.
    for (const sql of ["update order_terms set total=1", "delete from order_terms", "truncate order_terms", "delete from order_history"]) await assert.rejects(admin.query(sql), { code: "42501" });
    for (const table of ["order_terms", "request_revisions", "request_invites", "viewed_products"]) assert.equal((await asRuntime(stranger, "select * from " + table)).length, 0);
    await a.api("revise_quote", offer(id, 1), 409);
    await buyer.api("rfq_edit", { ...base, id, version: 1 }, 409);
    await buyer.api("rfq_cancel", { id, reason: "Late" }, 409);
    await buyer.api("quote_reject", { id: rival.id, revision: 1, reason: "Late" }, 409);
  });

  await t.test("each side takes only its own order steps", async () => {
    const step = (who, name, status, body) => who.api("order_" + name, { id: order, ...body }, status);
    for (const name of ["confirm", "dispatch", "deliver", "close"]) await step(b, name, 404);
    await stranger.api("order_detail", { id: order }, 404);
    await step(buyer, "confirm", 403);
    await step(a, "dispatch", 409);
    await step(sales, "confirm");
    await step(a, "confirm", 409);
    await step(buyer, "dispatch", 403);
    await step(a, "problem", 400);
    // After confirmation the other side must agree.
    assert.equal((await step(buyer, "cancel", 200, { reason: "Project stopped" })).status, "confirmed");
    await step(a, "dispatch", 409);
    await step(buyer, "cancel_answer", 409, { agree: true });
    await step(stranger, "cancel_answer", 404, { agree: true });
    await step(a, "cancel_answer", 200, { agree: false });
    await step(a, "dispatch");
    await step(a, "deliver", 403);
    await step(buyer, "cancel", 409, { reason: "Too late" });
    await step(buyer, "problem", 200, { note: "Two boxes are wet" });
    assert.match((await notes(a.org))[0].body, /Two boxes are wet/);
    await step(buyer, "close", 409);
    await step(buyer, "deliver");
    await step(a, "close", 403);
    assert.equal((await step(buyer, "close")).status, "closed");
    await step(buyer, "problem", 409, { note: "Late" });
    const { history } = await a.api("order_detail", { id: order });
    assert.deepEqual(history.map((h) => h.action), ["placed", "confirmed", "cancel_requested", "cancel_refused", "dispatched", "problem", "delivered", "closed"]);
    // Colleagues see who acted. The other business sees only the company.
    assert.deepEqual([history[1].person, history[0].person, history[0].mine], [sales.email, null, false]);
    assert.ok((await buyer.api("order_list", { status: "closed" })).orders.some((o) => o.id === order));
    assert.equal((await stranger.api("order_list", {})).orders.length, 0);
  });

  await t.test("cancelled work closes the deal with a reason", async () => {
    const make = async () => {
      const { id } = await buyer.api("rfq", base), q = await a.api("quote", offer(id, 500));
      return [q.id, (await buyer.api("accept", { id: q.id })).id];
    };
    const [q1, o1] = await make();
    await a.api("order_cancel", { id: o1 }, 400);
    assert.equal((await a.api("order_cancel", { id: o1, reason: "Machine failure" })).status, "cancelled");
    assert.deepEqual(await deal(a.org, q1), { stage: "lost", lost_reason: "Order cancelled by the supplier: Machine failure" });
    await a.api("order_confirm", { id: o1 }, 409);
    const [q2, o2] = await make();
    await a.api("order_confirm", { id: o2 });
    await buyer.api("order_cancel", { id: o2, reason: "Budget" });
    assert.equal((await deal(a.org, q2)).stage, "won");
    assert.equal((await a.api("order_cancel_answer", { id: o2, agree: true })).status, "cancelled");
    assert.deepEqual(await deal(a.org, q2), { stage: "lost", lost_reason: "Order cancelled by the buyer: Budget" });
    const { id } = await buyer.api("rfq", base), q3 = await b.api("quote", offer(id, 500));
    await stranger.api("rfq_cancel", { id, reason: "Not mine" }, 409);
    await buyer.api("rfq_cancel", { id }, 400);
    await buyer.api("rfq_cancel", { id, reason: "Plan changed" });
    assert.deepEqual(await deal(b.org, q3.id), { stage: "lost", lost_reason: "Buyer cancelled the request: Plan changed" });
    await b.api("revise_quote", offer(id, 1), 409);
    await c.api("quote", offer(id, 1), 409);
    await buyer.api("accept", { id: q3.id }, 409);
  });

  await t.test("an expired request closes without a job", async () => {
    const { id } = await buyer.api("rfq", base), q = await a.api("quote", offer(id, 500));
    await one("update requests set expires=now()-interval '1 minute' where id=$1", id);
    const list = await buyer.api("rfq_list", { status: "expired" });
    assert.ok(list.requests.some((r) => r.id === id) && list.counts.expired >= 1);
    await buyer.api("rfq_edit", { ...base, id, version: 1, days: 30 }, 409);
    await buyer.api("rfq_cancel", { id, reason: "Late" }, 409);
    await buyer.api("rfq_invite", { id, suppliers: [b.org] }, 409);
    await buyer.api("quote_reject", { id: q.id, revision: 1, reason: "Late" }, 409);
    await buyer.api("accept", { id: q.id }, 409);
    await b.api("quote", offer(id, 1), 409);
    await b.api("quote_decline", { request: id }, 409);
  });

  await t.test("recently viewed products keep the last twenty", async () => {
    await one("update organizations set plan='Pro',ends=now()+interval '1 day' where id=$1", c.org);
    const added = await all("insert into listings(org,title,category,details,price,minimum) select $1,'View '||n,'Physical','x',1,1 from generate_series(1,20) n returning id", c.org);
    for (const l of [item, big, ...added]) await buyer.api("viewed_product", { id: l.id });
    await buyer.api("viewed_product", { id: added[0].id });
    const { products } = await buyer.api("viewed_products", {});
    assert.deepEqual([products.length, products[0].id, products.some((p) => p.id === item.id)], [20, added[0].id, false]);
    assert.equal((await stranger.api("viewed_products", {})).products.length, 0);
    await a.api("viewed_product", { id: item.id }, 403);
    await buyer.api("viewed_product", { id: 2147483647 }, 404);
  });

  await t.test("the migration can run again on used data", async () => {
    const before = await one("select (select count(*) from order_terms)::int terms,(select count(*) from order_history)::int history");
    const { readFile } = await import("node:fs/promises");
    await admin.query(await readFile(new URL("030.sql", import.meta.url), "utf8"));
    assert.deepEqual(await one("select (select count(*) from order_terms)::int terms,(select count(*) from order_history)::int history"), before);
  });
});
