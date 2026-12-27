import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { actor, admin, all, one, randomUUID } from "./client-fixture.js";
test.after(() => admin.end());
const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), randomBytes(200)]);
// A second session for the plain file route, which needs a cookie and no JSON.
async function reader(who) {
  const token = randomBytes(32).toString("hex");
  await one("insert into sessions(digest,member) values($1,$2)", createHash("sha256").update(token).digest("hex"), who.id);
  return (id) => fetch(process.env.GROWTH_URL + "/files/" + id, { headers: { cookie: "cu=" + token } });
}
async function staff(role) {
  const org = await one("select id from organizations where kind='platform' limit 1");
  return actor("platform", role, org.id);
}
test("inbox, files and notice choices", async (t) => {
  const buyer = await actor("buyer"), stranger = await actor("buyer"), a = await actor("supplier"), sales = await actor("supplier", "sales", a.org), b = await actor("supplier");
  const item = await a.api("list", { title: "Valve " + randomUUID().slice(0, 6), category: "Physical", details: "Brass", price: 10, minimum: 1 });
  const list = async (who, body = {}) => who.api("inbox", body), notes = (org, kind) => all("select body,target from notifications where org=$1 and kind=$2 order by id desc", org, kind);
  const upload = (who, name = "Drawing.pdf", bytes = pdf, status) => who.api("file_upload", { name, data: bytes.toString("base64") }, status);
  const lead = await buyer.api("lead", { listing: item.id, consent: true, note: "Do you have DN50?" });
  let thread, request;

  await t.test("an inquiry opens one conversation for both sides", async () => {
    const [mine] = (await list(a)).threads, [theirs] = (await list(buyer)).threads;
    thread = mine.id;
    assert.deepEqual([mine.lead, mine.preview, theirs.id, mine.unread], [lead.id, "Do you have DN50?", thread, 0]);
    // The older command writes into the same conversation.
    await a.api("message", { id: lead.id, body: "Yes, in stock" });
    await a.api("thread_send", { id: thread, body: "Price 10 each" });
    const full = await buyer.api("thread", { id: thread });
    assert.deepEqual([full.messages.map((m) => [m.body, m.mine]), full.note, full.email, full.listing], [[["Yes, in stock", false], ["Price 10 each", false]], "Do you have DN50?", buyer.email, item.id]);
    assert.equal((await one("select count(*)::int n from messages where lead=$1", lead.id)).n, 2);
    assert.deepEqual((await notes(buyer.org, "message")).map((n) => n.target), ["thread:" + thread]);
  });

  await t.test("reading is personal and stays private", async () => {
    assert.equal((await list(buyer)).unread, 1);
    assert.equal((await list(buyer, { unread: true })).threads[0].unread, 2);
    const { messages } = await buyer.api("thread", { id: thread });
    await buyer.api("thread_read", { id: thread, last: messages[0].id });
    assert.equal((await list(buyer)).threads[0].unread, 1);
    await buyer.api("thread_read", { id: thread, last: 2147483647 });
    await buyer.api("thread_read", { id: thread, last: messages[0].id });
    assert.equal((await list(buyer)).unread, 0);
    assert.equal((await one("select last from thread_reads where thread=$1 and member=$2", thread, buyer.id)).last, messages[1].id);
    await buyer.api("thread_send", { id: thread, body: "Good" });
    const view = async () => [await buyer.api("thread", { id: thread }), await list(buyer)], before = await view();
    await a.api("thread_read", { id: thread, last: 2147483647 });
    // The owner has read it. The colleague and the buyer learn nothing from that.
    assert.deepEqual([(await list(a)).unread, (await list(sales)).unread], [0, 1]);
    assert.deepEqual(await view(), before);
  });

  await t.test("nobody else can list, read, send or mark", async () => {
    for (const who of [b, stranger]) {
      assert.deepEqual(await list(who), { threads: [], more: false, unread: 0 });
      await who.api("thread", { id: thread }, 404);
      await who.api("thread_send", { id: thread, body: "x" }, 404);
      await who.api("thread_read", { id: thread, last: 1 }, 404);
    }
    const verifier = await staff("support");
    await verifier.api("inbox", {}, 403);
    await buyer.api("thread_send", { id: thread, body: " " }, 400);
    await buyer.api("thread_send", { id: thread, body: "x".repeat(1001) }, 400);
  });

  await t.test("a request has one conversation for each supplier", async () => {
    request = (await buyer.api("rfq", { title: "Fittings " + randomUUID(), qty: 5 })).id;
    await stranger.api("thread_start", { request, supplier: a.org, body: "x" }, 404);
    // The buyer cannot write to a supplier that has no part in the request.
    await buyer.api("thread_start", { request, supplier: b.org, body: "x" }, 404);
    const asked = await b.api("thread_start", { request, body: "Which thread type?" });
    assert.equal((await b.api("thread_start", { request, body: "And the length?" })).thread, asked.thread);
    await a.api("thread", { id: asked.thread }, 404);
    await a.api("quote", { request, total: 50, terms: "Net 7", days: 5 });
    const other = await buyer.api("thread_start", { request, supplier: a.org, body: "Can you deliver Friday?" });
    assert.notEqual(other.thread, asked.thread);
    assert.deepEqual((await a.api("thread", { id: other.thread })).quotations.map((q) => q.total), [50]);
    assert.deepEqual((await b.api("thread", { id: asked.thread })).quotations, []);
    await buyer.api("rfq_cancel", { id: request, reason: "Done" });
    await b.api("thread_send", { id: asked.thread, body: "Understood" });
    const closed = (await buyer.api("rfq", { title: "Closed " + randomUUID(), qty: 5 })).id;
    await buyer.api("rfq_cancel", { id: closed, reason: "Done" });
    await b.api("thread_start", { request: closed, body: "x" }, 404);
  });

  await t.test("an order without an inquiry has a conversation", async () => {
    const fresh = await actor("buyer"), { id } = await fresh.api("rfq", { title: "Order " + randomUUID(), qty: 5 }), q = await b.api("quote", { request: id, total: 90, terms: "Net 7", days: 5 });
    const order = await fresh.api("accept", { id: q.id }), detail = await fresh.api("order_detail", { id: order.id });
    assert.ok(detail.thread);
    assert.equal((await b.api("order_detail", { id: order.id })).thread, detail.thread);
    assert.deepEqual((await b.api("thread", { id: detail.thread })).quotations.map((x) => [x.order, x.order_status]), [[order.id, "placed"]]);
    // A quotation from an inquiry stays in that conversation.
    const own = await a.api("quote_inquiry", { lead: lead.id, qty: 4, total: 40, terms: "Net 7", days: 5 }), made = await buyer.api("accept", { id: own.id });
    assert.equal((await buyer.api("order_detail", { id: made.id })).thread, thread);
  });

  await t.test("search, filter and paging", async () => {
    assert.deepEqual((await list(buyer, { q: "deliver friday" })).threads.length, 1);
    assert.equal((await list(buyer, { q: "100%" })).threads.length, 0);
    await all("insert into messages(thread,sender,body) select $1,$2,'Line '||n from generate_series(1,40) n", thread, a.org);
    const last = await buyer.api("thread", { id: thread });
    assert.deepEqual([last.messages.length, last.more, last.messages.at(-1).body], [30, true, "Line 40"]);
    const older = await buyer.api("thread", { id: thread, before: last.messages[0].id });
    assert.deepEqual([older.more, older.messages.at(-1).body, older.messages[0].body], [false, "Line 10", "Yes, in stock"]);
    const seller = await actor("supplier"), many = await actor("buyer");
    await one("update organizations set plan='Scale',ends=now()+interval '1 day' where id=$1", seller.org);
    const items = await all("insert into listings(org,title,category,details,price,minimum) select $1,'Item '||n,'Physical','x',1,1 from generate_series(1,23) n returning id", seller.org);
    await all("insert into leads(buyer,listing,note,contact,consent_at) select $1,x,'Hi',$2,now() from unnest($3::int[]) x", many.org, many.id, items.map((i) => i.id));
    const first = await list(many), second = await list(many, { page: 1 });
    assert.deepEqual([first.threads.length, first.more, second.threads.length, second.more, new Set([...first.threads, ...second.threads].map((x) => x.id)).size], [20, true, 3, false, 23]);
  });

  await t.test("a repeated send adds one message", async () => {
    const key = randomUUID(), body = { id: thread, body: "Once", key };
    const [x, y] = await Promise.all([a.api("thread_send", body), a.api("thread_send", body)]);
    assert.equal(x.id, y.id);
    assert.equal((await one("select count(*)::int n from messages where key=$1", key)).n, 1);
  });

  let file, evidence;
  await t.test("attachments open for the two businesses only", async () => {
    await upload(a, "x.pdf", Buffer.from("<html>"), 400);
    await upload(a, "x.pdf", Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(1048576)]), 400);
    await a.api("file_upload", { name: "x", data: "%%%" }, 400);
    file = await upload(a, '../Größe "1".exe');
    assert.deepEqual([file.mime, file.size], ["application/pdf", pdf.length]);
    assert.ok(file.name.endsWith(".pdf") && !/["/\\]/.test(file.name));
    const [asSender, asColleague, asBuyer, asB, asStranger] = await Promise.all([a, sales, buyer, b, stranger].map(reader));
    // Before it is sent, only the uploader can open it.
    assert.deepEqual(await Promise.all([asSender, asColleague, asBuyer].map(async (get) => (await get(file.id)).status)), [200, 404, 404]);
    await sales.api("thread_send", { id: thread, body: "Mine", files: [file.id] }, 409);
    await b.api("thread_send", { id: (await list(b)).threads[0].id, body: "Guess", files: [file.id] }, 409);
    await a.api("thread_send", { id: thread, files: [file.id] });
    const sent = (await buyer.api("thread", { id: thread })).messages.at(-1);
    assert.deepEqual([sent.body, sent.files.map((f) => f.id)], ["Sent a file", [file.id]]);
    const res = await asBuyer(file.id);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), pdf);
    assert.match(res.headers.get("content-disposition"), /^attachment; filename="[\x20-\x7e]+"; filename\*=UTF-8''/);
    assert.deepEqual([res.headers.get("x-content-type-options"), res.headers.get("cache-control"), res.headers.get("content-type")], ["nosniff", "private, no-cache", "application/pdf"]);
    for (const get of [asB, asStranger, (id) => fetch(process.env.GROWTH_URL + "/files/" + id)]) assert.equal((await get(file.id)).status, 404);
    assert.equal((await asB(randomUUID())).status, 404);
    assert.equal((await asBuyer("1")).status, 404);
    // A sent file cannot move to another message, and a refused send leaves nothing behind.
    const before = (await one("select count(*)::int n from messages")).n;
    await a.api("thread_send", { id: thread, body: "Again", files: [file.id] }, 409);
    await buyer.api("thread_send", { id: thread, body: "Take", files: [file.id] }, 409);
    assert.equal((await one("select count(*)::int n from messages")).n, before);
    const more = [];
    for (let i = 0; i < 4; i++) more.push((await upload(a, "f" + i)).id);
    await a.api("thread_send", { id: thread, files: more }, 400);
    await a.api("thread_send", { id: thread, body: "Three", files: more.slice(0, 3) });
    assert.equal((await buyer.api("thread", { id: thread })).messages.at(-1).files.length, 3);
    await one("update organizations set status='suspended' where id=$1", buyer.org);
    assert.match((await a.api("thread_send", { id: thread, body: "Hello" }, 409)).error, /suspended/);
    assert.equal((await a.api("thread", { id: thread })).suspended, true);
    assert.equal((await list(a, { q: "Three" })).threads[0].suspended, true);
    await one("update organizations set status='verified' where id=$1", buyer.org);
  });

  await t.test("old unsent files go away, and the hourly limit holds", async () => {
    const old = await upload(b);
    await one("update files set created=now()-interval '2 days' where id=$1", old.id);
    await upload(b);
    assert.equal((await one("select (select count(*) from files where id=$1)::int+(select count(*) from file_data where file=$1)::int n", old.id)).n, 0);
    await all("insert into files(org,member,purpose,name,mime,size,store) select $1,$2,'message','x.pdf','application/pdf',1,'database' from generate_series(1,59)", b.org, b.id);
    assert.match((await upload(b, "x", pdf, 409)).error, /Too many files/);
  });

  await t.test("verification documents open for the owner and for verifiers only", async () => {
    const fresh = await actor("supplier");
    await one("update organizations set status='pending' where id=$1", fresh.org);
    const colleague = await actor("supplier", "sales", fresh.org), verifier = await staff("verifier"), support = await staff("support");
    evidence = await fresh.api("evidence_upload", { name: "Certificate", data: pdf.toString("base64") });
    await colleague.api("evidence_upload", { name: "x", data: pdf.toString("base64") }, 403);
    await verifier.api("evidence_upload", { name: "x", data: pdf.toString("base64") }, 403);
    const open = async (who) => (await (await reader(who))(evidence.id)).status;
    assert.deepEqual([await open(fresh), await open(verifier), await open(colleague), await open(support), await open(a), await open(buyer)], [200, 200, 404, 404, 404, 404]);
    assert.equal((await verifier.api("evidence_list", { org: fresh.org })).files.length, 1);
    await support.api("evidence_list", { org: fresh.org }, 403);
    await a.api("evidence_list", { org: fresh.org }, 403);
    assert.deepEqual((await a.api("evidence_list", {})).files, []);
    await a.api("evidence_remove", { file: evidence.id }, 404);
    await a.api("thread_send", { id: thread, files: [evidence.id] }, 409);
    for (let i = 0; i < 4; i++) await fresh.api("evidence_upload", { name: "x", data: pdf.toString("base64") });
    await fresh.api("evidence_upload", { name: "x", data: pdf.toString("base64") }, 409);
    await fresh.api("evidence_remove", { file: evidence.id });
    assert.equal(await open(fresh), 404);
  });

  await t.test("important events create a notice", async () => {
    const shop = await actor("supplier");
    await one("update organizations set status='pending' where id=$1", shop.org);
    await one("update organizations set status='verified' where id=$1", shop.org);
    assert.match((await notes(shop.org, "verification"))[0].body, /is verified/);
    const joined = await actor("supplier", "sales", shop.org);
    assert.equal((await notes(shop.org, "team")).length, 1);
    await one("update members set disabled=true where id=$1", joined.id);
    await one("update members set disabled=false where id=$1", joined.id);
    assert.equal((await notes(shop.org, "team")).length, 2);
    const { due } = await shop.api("subscription_preview", { plan: "Pro", cycle: "monthly" });
    await shop.api("subscription_change", { plan: "Pro", cycle: "monthly", revision: 0, due });
    await shop.api("subscription_renew", { revision: 1, outcome: "failed" });
    await shop.api("subscription_renew", { revision: 2, outcome: "paid" });
    assert.deepEqual((await notes(shop.org, "billing")).map((n) => n.body.split(" until ")[0]), ["Your plan is renewed", "The payment failed. Your plan stays active", "Your plan is active"]);
    const listing = await shop.api("list", { title: "Ad", category: "Physical", details: "x", price: 1, minimum: 1 });
    const campaign = await one("insert into campaigns(org,listing,objective,audience,days,budget) values($1,$2,'x','x',5,5) returning id", shop.org, listing.id);
    for (const status of ["proposed", "approved"]) await one("update campaigns set status=$2,proposal='x' where id=$1", campaign.id, status);
    assert.deepEqual((await notes(shop.org, "campaign")).map((n) => n.body), ["The campaign is approved.", "A campaign proposal waits for your decision."]);
  });

  await t.test("each person chooses notices, and important kinds stay on", async () => {
    const kinds = (await buyer.api("preferences", {})).kinds;
    assert.ok(kinds.every((k) => k.on) && !kinds.some((k) => k.kind === "inquiry"));
    assert.deepEqual((await buyer.api("preferences", {})).channels.map((x) => x.available), [true, false, false]);
    for (const off of [["order"], ["security"], ["billing"], ["nope"], "message"]) await a.api("save_preferences", { off }, 400);
    const count = async (who) => (await who.api("state")).notifications.filter((n) => n.kind === "message").length;
    assert.ok((await count(a)) > 0);
    await a.api("save_preferences", { off: ["message", "quote"] });
    assert.deepEqual([await count(a), (await count(sales)) > 0], [0, true]);
    // Hidden notices stay unread for the colleagues.
    await one("update notifications set read=null where org=$1", a.org);
    await a.api("read_notifications", { id: 2147483647 });
    assert.ok((await one("select count(*)::int n from notifications where org=$1 and kind='message' and read is null", a.org)).n > 0);
    await a.api("save_preferences", { off: [] });
    assert.ok((await count(a)) > 0);
    await assert.rejects(admin.query("insert into muted_kinds(member,kind) values($1,'order')", [a.id]), { code: "23514" });
  });

  await t.test("the migrations can run again on used data", async () => {
    const { readFile } = await import("node:fs/promises");
    const state = () => one("select (select count(*) from threads)::int threads,(select count(*) from messages)::int messages,(select count(*) from files)::int files,(select count(*) from thread_reads)::int reads");
    const before = await state();
    for (const name of ["018.sql", "028.sql", "030.sql", "031.sql", "033.sql"]) await admin.query(await readFile(new URL(name, import.meta.url), "utf8"));
    assert.deepEqual(await state(), before);
    await b.api("thread", { id: thread }, 404);
    assert.equal((await buyer.api("thread", { id: thread })).id, thread);
  });
});
