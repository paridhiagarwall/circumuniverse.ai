// Independent QA: races between two parties and results that cross module borders. Run through growth/stack.sh.
// A `todo` test holds an open defect of docs/qa/QA_DEFECT_REGISTER.md.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { actor, admin, all, one } from "./client-fixture.js";
import { fixtureToken } from "./fixture-mail.js";
import { roomInWindow } from "./window-fixture.js";
const url = process.env.GROWTH_URL;
test.after(() => admin.end());
const outcome = (call) => call.then(() => 200, (error) => { if (![403, 404, 409].includes(error.actual)) throw error; return error.actual; });
const quoted = async () => {
  const seller = await actor("supplier"), buyer = await actor("buyer");
  const request = (await buyer.api("rfq", { title: "Boxes", qty: 5 })).id;
  const quote = (await seller.api("quote", { request, total: 100, terms: "On delivery", days: 5 })).id;
  return { seller, buyer, request, quote };
};
const confirmed = async () => {
  const deal = await quoted(), order = (await deal.buyer.api("accept", { id: deal.quote, revision: 1 })).id;
  await deal.seller.api("order_confirm", { id: order });
  return { ...deal, order };
};
const listing = async (org, title = "Offer " + randomUUID()) =>
  (await one("insert into listings(org,title,category,details,price,minimum) values($1,$2,'Physical','Synthetic',100,1) returning id", org, title)).id;
const rounds = 6;

test("acceptance against a withdrawal, a revision or a cancelled request has one consistent result", async () => {
  for (const [action, body] of [
    ["quote_withdraw", ({ request }) => ({ request })],
    ["revise_quote", ({ request }) => ({ request, total: 999, terms: "Later", days: 5 })],
    ["rfq_cancel", ({ request }) => ({ id: request, reason: "Not needed" })],
  ])
    for (let n = 0; n < rounds; n++) {
      const deal = await quoted(), other = action === "rfq_cancel" ? deal.buyer : deal.seller;
      const [accepted, changed] = await Promise.all([
        outcome(deal.buyer.api("accept", { id: deal.quote, revision: 1 })),
        outcome(other.api(action, body(deal))),
      ]);
      const orders = await all("select q.total,p.status from orders p join quotes q on q.id=p.quote where p.request=$1", deal.request);
      assert.notEqual(accepted === 200, changed === 200, `${action}: exactly one side wins, got ${accepted} and ${changed}`);
      assert.equal(orders.length, accepted === 200 ? 1 : 0, action);
      // The buyer never owes a price that was not on the screen.
      if (orders.length) assert.equal(orders[0].total, 100);
    }
});

test("dispatch against a cancellation never leaves an order in both states", async () => {
  for (let n = 0; n < rounds; n++) {
    const { seller, buyer, order } = await confirmed();
    const [sent, asked] = await Promise.all([outcome(seller.api("order_dispatch", { id: order })), outcome(buyer.api("order_cancel", { id: order, reason: "Wrong size" }))]);
    const saved = await one("select status,cancel_by from orders where id=$1", order);
    // One side wins. The other side reads a conflict.
    assert.deepEqual([sent, asked].sort(), [200, 409]);
    assert.deepEqual(saved, sent === 200 ? { status: "dispatched", cancel_by: null } : { status: "confirmed", cancel_by: buyer.org });
  }
});

test("a cancelled order leaves the sales totals and closes the deal as lost", async () => {
  const { seller, buyer, quote } = await quoted(), order = (await buyer.api("accept", { id: quote, revision: 1 })).id;
  const won = (await seller.api("state")).summary;
  await buyer.api("order_cancel", { id: order, reason: "Wrong size" });
  const after = (await seller.api("state")).summary;
  assert.notDeepEqual(after, won);
  assert.deepEqual(await all("select stage from deals where org=$1", seller.org), [{ stage: "lost" }]);
});

test("a suspended buyer's open request disappears and takes no quotation", async () => {
  const { buyer } = await quoted(), seller = await actor("supplier");
  const request = (await buyer.api("rfq", { title: "Second", qty: 5 })).id;
  await one("update organizations set status='suspended' where id=$1", buyer.org);
  assert.notEqual(await outcome(seller.api("quote", { request, total: 10, terms: "x", days: 5 })), 200);
  assert.deepEqual(await all("select id from quotes where request=$1", request), []);
});

test("QA-04 the public store address does not show a buyer", async () => {
  const buyer = await actor("buyer");
  const state = await (await fetch(`${url}/v1/state?store=${buyer.org}`)).json();
  assert.equal(state.store, null);
});

test("QA-11 campaign results cannot have a date before the campaign started", async () => {
  const seller = await actor("supplier"), staff = await actor("platform", "ads", (await one("select org from members where email='ads@example.test'")).org);
  const { id } = await seller.api("campaign", { listing: await listing(seller.org), objective: "o", audience: "a", budget: 100, days: 5 });
  const move = async (who, status, extra) => who.api("advance", { id, status, version: (await one("select version from campaigns where id=$1", id)).version, ...extra });
  await move(staff, "proposed", { proposal: "One week" });
  await move(seller, "approved");
  await move(staff, "active");
  await staff.api("ad_result", { campaign: id, day: "1990-01-01", impressions: 5, clicks: 5, source: "Synthetic" }, 400);
});

test("QA-12 mark all read on an older page also reads the newer notices", async () => {
  const seller = await actor("supplier");
  for (let n = 0; n < 30; n++) await one("insert into notifications(org,kind,subject,page) values($1,'guidance',$2,'Leads')", seller.org, "Notice " + n);
  const ids = (await all("select id from notifications where org=$1 order by id desc", seller.org)).map((x) => x.id);
  // The older page still knows the newest notice, and the button sends that one.
  const older = await (await fetch(`${url}/v1/state?notificationsCursor=${Buffer.from(`[${ids[24]}]`).toString("base64url")}`, { headers: { cookie: seller.cookie } })).json();
  assert.equal(older.newestNotice, ids[0]);
  await seller.api("read_notifications", { id: ids[3], one: true });
  assert.equal((await one("select count(*)::int n from notifications where org=$1 and read is null", seller.org)).n, 29);
  await seller.api("read_notifications", { id: older.newestNotice });
  assert.equal((await one("select count(*)::int n from notifications where org=$1 and read is null", seller.org)).n, 0);
});

test("QA-25 a live product cannot take a title that looks the same as a hidden one", async () => {
  const seller = await actor("supplier"), staff = await actor("platform", "admin", (await one("select org from members where email='admin@example.test'")).org);
  const hidden = await listing(seller.org, "Fake Bosch drill"), live = await listing(seller.org, "Clean item");
  await staff.api("moderate", { id: hidden, reason: "Counterfeit" });
  // U+200B has no width, so a buyer reads the hidden title.
  await outcome(seller.api("edit_listing", { id: live, title: "Fake Bo\u200bsch drill", category: "Physical", details: "d", price: 5, minimum: 1 }));
  assert.deepEqual(await all("select id from listings where org=$1 and visible and title<>'Clean item'", seller.org), []);
});

// The sign-up flow: what a stranger who knows only an address can do.
const own = "correct horse battery", foreign = "stranger horse battery";
const mail = () => "qa" + randomUUID().slice(0, 12) + "@example.test";
const post = async (action, body, cookie = "") => {
  const res = await fetch(url + "/v1/" + action, { method: "POST", headers: { cookie, "X-Workspace": "growth", "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const register = (email, password) => post("register", { kind: "buyer", name: "Firm " + randomUUID(), city: "Pune", evidence: "Synthetic", email, password });
const boss = async () => {
  const seller = await actor("supplier");
  await one("update organizations set plan='Pro',cycle='monthly',period_start=now(),anchor=now(),ends=now()+interval '20 days' where id=$1", seller.org);
  return seller;
};

test("one of four confirmations at the same moment opens the account, and a late registration changes nothing", async () => {
  const email = mail();
  await register(email, own);
  const token = await fixtureToken(email), results = await Promise.all([1, 2, 3, 4].map(() => post("confirm", { email, password: own, token })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401, 401, 401]);
  await register(email, foreign);
  assert.equal((await post("login", { email, password: foreign })).status, 401);
  assert.equal((await post("login", { email, password: own })).status, 200);
});

test("QA-28 a stranger's registration does not keep an invited colleague out", async () => {
  const owner = await boss(), email = mail();
  await register(email, foreign);
  assert.equal((await post("invite", { email }, owner.cookie)).status, 200);
  assert.equal((await post("join", { email, password: own, token: await fixtureToken(email, "invite") })).status, 200);
});

test("QA-29 a stranger cannot use up the confirmation messages of a new owner", async () => {
  const email = mail(), waiting = "from confirmations c join members m on m.id=c.member where m.email=$1";
  // Three hours with two messages each. The hour count is removed in place of waiting.
  for (let hour = 0; hour < 3; hour++) {
    await register(email, foreign);
    await register(email, foreign);
    await one("delete from rate_limits where key=encode(sha256(convert_to('mail:3600:'||$1,'UTF8')),'hex')", email);
  }
  await one("update confirmations set expires=now()-interval '1 minute' where member=(select id from members where email=$1)", email);
  await register(email, own);
  assert.equal((await one("select count(*)::int n " + waiting + " and expires>now()", email)).n, 1, "The owner has a valid token");
});

test("QA-30 the message limit does not tell a business owner whether an address has an account", async () => {
  const owner = await boss(), answers = [];
  for (const email of [(await actor("buyer")).email, mail()]) {
    await register(email, foreign);
    await post("resend", { email });
    answers.push((await post("invite", { email }, owner.cookie)).status);
  }
  assert.equal(answers[0], answers[1]);
});

test("QA-33 a decision about a stranger's registration does not reach the owner", async () => {
  const email = mail(), staff = await actor("platform", "admin", (await one("select org from members where email='admin@example.test'")).org);
  await register(email, foreign);
  const first = await fixtureToken(email), { org } = await one("select org from members where email=$1", email);
  await post("reject", { id: org, version: 1, reason: "Junk data" }, staff.cookie);
  await register(email, own);
  assert.equal((await post("confirm", { email, password: own, token: await fixtureToken(email, "confirm", first) })).status, 200);
  assert.equal((await one("select status from organizations where id=$1", org)).status, "pending");
});

test("QA-28 a waiting registration leaves after seven days, and a confirmed business stays", async () => {
  const [old, fresh, done] = [mail(), mail(), mail()];
  for (const email of [old, fresh, done]) await register(email, own);
  assert.equal((await post("confirm", { email: done, password: own, token: await fixtureToken(done) })).status, 200);
  await one("update reviews set submitted=now()-interval '8 days' where org in (select org from members where email=any($1))", [old, done]);
  assert.ok((await one("select run_maintenance() report")).report.waiting >= 1);
  assert.deepEqual((await all("select email from members where email=any($1) order by email", [old, fresh, done])).map((m) => m.email), [fresh, done].sort());
});

test("QA-32 wrong sign-ins of a stranger do not block the owner's confirmation", async () => {
  const email = mail();
  await register(email, own);
  const token = await fixtureToken(email);
  // Ten wrong sign-ins. The count is set here, because the server also limits one address of the network.
  await roomInWindow(300, 15);
  await post("login", { email, password: foreign });
  await one("update rate_limits set hits=10 where key=encode(sha256(convert_to('signin:'||$1,'UTF8')),'hex')", email);
  assert.equal((await post("login", { email, password: own })).status, 429);
  assert.equal((await post("confirm", { email, password: own, token: "0".repeat(64) })).status, 429, "A wrong token shares the count of the address");
  assert.equal((await post("confirm", { email, password: own, token })).status, 200);
});
