import test from "node:test";
import assert from "node:assert/strict";
import { actor, admin, all, one, randomUUID } from "./client-fixture.js";
test.after(() => admin.end());
test("supplier CRM", async (t) => {
  const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org), rival = await actor("supplier"), buyer = await actor("buyer");
  const board = async (who = seller) => (await who.api("crm_board", {})).deals;
  const listing = await seller.api("list", { title: "Carton " + randomUUID().slice(0, 6), category: "SaaS", details: "Demo", price: 10, minimum: 1 });
  await t.test("an inquiry becomes a contact and a deal", async () => {
    await buyer.api("lead", { listing: listing.id, consent: true, note: "Please show me" });
    const [deal] = await board();
    assert.deepEqual([deal.stage, deal.source, deal.email], ["new", "demo", buyer.email]);
    assert.equal((await board(rival)).length, 0);
    await buyer.api("crm_board", {}, 403);
    await seller.api("qualify", { id: deal.lead });
    assert.equal((await board())[0].stage, "qualified");
  });
  await t.test("stages follow the rules and stale moves are refused", async () => {
    const [deal] = await board();
    await seller.api("crm_move", { id: deal.id, stage: "lost", version: deal.version }, 400);
    await rival.api("crm_move", { id: deal.id, stage: "won", version: deal.version }, 409);
    await seller.api("crm_move", { id: deal.id, stage: "lost", reason: "Price", version: deal.version });
    await sales.api("crm_move", { id: deal.id, stage: "contacted", version: deal.version }, 409);
    await sales.api("crm_move", { id: deal.id, stage: "won", version: deal.version + 1 }, 409);
    await sales.api("crm_move", { id: deal.id, stage: "contacted", version: deal.version + 1 });
    const { activity } = await seller.api("crm_deal", { id: deal.id });
    assert.deepEqual(activity.filter((a) => a.kind === "stage").map((a) => [a.body, a.actor]).slice(0, 2), [["lost to contacted", sales.email], ["qualified to lost: Price", seller.email]]);
  });
  await t.test("owners must be active colleagues", async () => {
    const [deal] = await board(), body = { id: deal.id, title: deal.title, version: deal.version, value: 5000, tags: "Pune, urgent, pune", priority: "high" };
    await seller.api("crm_save_deal", { ...body, owner: rival.id }, 409);
    await seller.api("crm_save_deal", { ...body, owner: sales.id });
    const [saved] = await board();
    assert.deepEqual([saved.owner, saved.value, saved.priority, saved.tags], [sales.id, 5000, "high", ["pune", "urgent"]]);
    assert.deepEqual((await seller.api("crm_board", {})).team.map((m) => m.id), [seller.id, sales.id]);
    await rival.api("crm_deal", { id: deal.id }, 404);
  });
  await t.test("quotations and orders move their deals", async () => {
    const rfq = await buyer.api("rfq", { title: "Boxes " + randomUUID(), qty: 10 });
    const quote = await seller.api("quote", { request: rfq.id, total: 900, terms: "7 days", days: 7 });
    await rival.api("quote", { request: rfq.id, total: 950, terms: "9 days", days: 7 });
    const find = async (who) => (await board(who)).find((d) => d.source === "rfq");
    assert.deepEqual([(await find(seller)).stage, (await find(seller)).value], ["quoted", 900]);
    await seller.api("revise_quote", { request: rfq.id, total: 850, terms: "7 days", days: 7 });
    assert.deepEqual([(await find(seller)).stage, (await find(seller)).value], ["negotiation", 850]);
    await buyer.api("accept", { id: quote.id, revision: 2 });
    assert.equal((await find(seller)).stage, "won");
    assert.deepEqual([(await find(rival)).stage, (await find(rival)).lost_reason], ["lost", "Buyer accepted another quotation"]);
    const won = await find(seller);
    await seller.api("crm_move", { id: won.id, stage: "contacted", version: won.version }, 409);
    // An order wins over a stage that a person set by hand.
    const second = await buyer.api("rfq", { title: "Tape " + randomUUID(), qty: 5 });
    const offer = await seller.api("quote", { request: second.id, total: 100, terms: "x", days: 7 });
    const tape = (await board(seller)).find((d) => d.title.startsWith("Tape"));
    await seller.api("crm_move", { id: tape.id, stage: "lost", reason: "No answer", version: tape.version });
    await buyer.api("accept", { id: offer.id });
    assert.equal((await board(seller)).find((d) => d.id === tape.id).stage, "won");
    // One buyer is one contact, even after an inquiry and a quotation.
    assert.equal((await one("select count(*)::int n from contacts where org=$1", seller.org)).n, 1);
  });
  await t.test("a colleague who left never blocks a buyer", async () => {
    const [winner, loser, customer] = [await actor("supplier"), await actor("supplier"), await actor("buyer")];
    const left = await actor("supplier", "sales", loser.org);
    const rfq = await customer.api("rfq", { title: "Lids " + randomUUID(), qty: 10 });
    const good = await winner.api("quote", { request: rfq.id, total: 90, terms: "x", days: 7 });
    await loser.api("quote", { request: rfq.id, total: 95, terms: "x", days: 7 });
    const own = async () => (await board(loser)).find((d) => d.source === "rfq");
    const deal = await own();
    await one("update deals set owner=$2 where id=$1", deal.id, left.id);
    await one("update members set disabled=true where id=$1", left.id);
    await loser.api("revise_quote", { request: rfq.id, total: 94, terms: "x", days: 7 });
    await customer.api("accept", { id: good.id });
    assert.deepEqual([(await own()).stage, (await own()).owner], ["lost", left.id]);
  });
  await t.test("a deal won by mistake can move back, and an imported contact joins its buyer", async () => {
    const [seller, customer] = [await actor("supplier"), await actor("buyer")];
    await seller.api("crm_save_contact", { name: "Known", email: customer.email });
    // The saved address belongs to the buyer only after the buyer shares it in an inquiry.
    const item = await seller.api("list", { title: "Bags", category: "Physical", details: "x", price: 1, minimum: 1 });
    await customer.api("lead", { listing: item.id, note: "x", consent: true });
    const rfq = await customer.api("rfq", { title: "Bags " + randomUUID(), qty: 10 });
    await seller.api("quote", { request: rfq.id, total: 90, terms: "x", days: 7 });
    assert.equal((await one("select count(*)::int n from contacts where org=$1 and partner=$2", seller.org, customer.org)).n, 1);
    assert.equal((await one("select count(*)::int n from contacts where org=$1", seller.org)).n, 1);
    const [deal] = await board(seller);
    await seller.api("crm_move", { id: deal.id, stage: "won", version: deal.version });
    await seller.api("crm_move", { id: deal.id, stage: "negotiation", version: deal.version + 1 });
  });
  await t.test("imports need permission, skip duplicates and report bad rows", async () => {
    const contacts = [{ name: "Asha", email: "ASHA@example.test", tags: "Lead" }, { name: "Asha again", email: "asha@example.test" }, { name: "" }, { name: "Bad", email: "nope" }, { name: "Ravi", phone: "+91 98765 43210" }];
    await seller.api("crm_import", { contacts }, 400);
    assert.deepEqual(await seller.api("crm_import", { contacts, permission: true }), { added: 2, duplicates: 1, invalid: [3, 4] });
    await seller.api("crm_save_contact", { name: "Copy", email: "asha@example.test" }, 409);
    const extra = await seller.api("crm_save_contact", { name: "Ravi K", phone: "+91 98765 43210" });
    assert.equal(extra.similar[0].name, "Ravi");
    assert.equal((await rival.api("crm_export", {})).contacts.some((c) => c.name === "Asha"), false);
    assert.equal((await seller.api("crm_contacts", { q: "asha" })).contacts.length, 1);
    const deal = await seller.api("crm_save_deal", { contact: extra.id, title: "Yearly supply" });
    await rival.api("crm_save_deal", { contact: extra.id, title: "Not mine" }, 404);
    const task = await sales.api("crm_save_task", { deal: deal.id, title: "Call Ravi", due: "2020-01-31" });
    const { tasks } = await seller.api("crm_tasks", {});
    assert.deepEqual([tasks[0].title, tasks[0].due, tasks[0].late, tasks[0].owner], ["Call Ravi", "2020-01-31", true, sales.id]);
    await seller.api("crm_save_task", { title: "Bad", due: "2020-02-31x" }, 400);
    await rival.api("crm_done_task", { id: task.id, done: true }, 404);
    await seller.api("crm_done_task", { id: task.id, done: true });
    assert.equal((await all("select 1 from tasks where org=$1 and done is null", seller.org)).length, 0);
  });
  await t.test("a contact is erased on request, and a task can change or go", async () => {
    const alone = await seller.api("crm_save_contact", { name: "Meera", email: "meera@example.test" });
    const known = await seller.api("crm_save_contact", { name: "Dev", company: "Dev Traders", email: "dev@example.test", phone: "+91 90000 00001", tags: "vip" });
    const deal = await seller.api("crm_save_deal", { contact: known.id, title: "Half-yearly supply" });
    await rival.api("crm_delete_contact", { id: alone.id }, 404);
    assert.deepEqual(await sales.api("crm_delete_contact", { id: alone.id }), { result: "deleted" });
    assert.deepEqual(await seller.api("crm_delete_contact", { id: known.id }), { result: "cleared" });
    await seller.api("crm_delete_contact", { id: alone.id }, 404);
    const left = await one("select * from contacts where id=$1", known.id);
    assert.deepEqual([left.name, left.company, left.email, left.phone, left.tags, left.partner], ["Removed contact " + known.id, "", null, null, [], null]);
    assert.ok(await one("select 1 from deals where id=$1", deal.id));
    const task = await seller.api("crm_save_task", { title: "Send sample", due: "2030-01-31" });
    await seller.api("crm_save_task", { id: task.id, title: "Send two samples", due: "", owner: sales.id });
    const saved = await one("select title,due,owner from tasks where id=$1", task.id);
    assert.deepEqual([saved.title, saved.due, saved.owner], ["Send two samples", null, sales.id]);
    await rival.api("crm_save_task", { id: task.id, title: "Mine" }, 404);
    await rival.api("crm_delete_task", { id: task.id }, 404);
    await seller.api("crm_delete_task", { id: task.id });
    await seller.api("crm_delete_task", { id: task.id }, 404);
  });
  await t.test("the database refuses writes outside the CRM commands", async () => {
    for (const table of ["contacts", "deals", "deal_activity", "tasks"])
      assert.equal((await one("select has_table_privilege('growth_runtime','growth.'||$1,'DELETE') d", table)).d, false);
  });
});
