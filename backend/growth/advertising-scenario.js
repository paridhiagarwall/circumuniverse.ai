import test from "node:test";
import assert from "node:assert/strict";
import { actor, admin, one, randomUUID } from "./client-fixture.js";
import { channels } from "./ad-channels.js";
test.after(() => admin.end());
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
test("managed advertising", async (t) => {
  const platform = (await one("select id from organizations where kind='platform' limit 1")).id;
  const seller = await actor("supplier"), sales = await actor("supplier", "sales", seller.org), rival = await actor("supplier");
  const ads = await actor("platform", "ads", platform), lead = await actor("platform", "ads", platform), support = await actor("platform", "support", platform);
  await one("update organizations set bio='Boxes' where id=$1", seller.org);
  const listing = await seller.api("list", { title: "Box " + randomUUID().slice(0, 6), category: "Physical", details: "Box", price: 10, minimum: 1 });
  const request = (extra = {}) => seller.api("campaign", { listing: listing.id, objective: "Inquiries", audience: "Pune factories", budget: 1000, days: 10, ...extra });
  const detail = (who, id, status) => who.api("ad_detail", { id }, status);
  const step = async (who, id, status, extra = {}, code = 200) => who.api("advance", { id, status, version: (await one("select version from campaigns where id=$1", id)).version, ...extra }, code);

  await t.test("an outside channel needs a second staff member and the customer", async () => {
    const { id } = await request({ channel: "google", region: "Pune" });
    await step(ads, id, "proposed", { proposal: "Search ads" }, 409);
    await step(seller, id, "review", { proposal: "Mine" }, 403);
    await step(support, id, "review", { proposal: "Mine" }, 403);
    await step(ads, id, "review", { proposal: "Search ads", fee: 200 });
    await step(ads, id, "proposed", {}, 409);
    assert.equal((await detail(ads, id)).campaign.can_review, false);
    await step(lead, id, "proposed");
    await step(sales, id, "approved", {}, 403);
    await step(rival, id, "approved", {}, 403);
    await seller.api("advance", { id, status: "approved", version: 1 }, 409);
    await step(seller, id, "requested", { reason: "Fee is too high" });
    await step(ads, id, "review", { proposal: "Search ads", fee: 100 });
    await step(lead, id, "proposed");
    await step(seller, id, "approved");
    assert.deepEqual((await detail(seller, id)).entries.map((e) => [e.kind, e.amount]), [["fee", 100], ["budget", 1000]]);

    // The customer sees the text before anything can start.
    await step(ads, id, "active", { reference: "G-1" }, 409);
    const creative = await ads.api("ad_creative", { campaign: id, headline: "Boxes in Pune", body: "Ask for a price" });
    await ads.api("ad_creative_decide", { id: creative.id, decision: "approved" }, 403);
    await rival.api("ad_creative_decide", { id: creative.id, decision: "approved" }, 409);
    await seller.api("ad_creative_decide", { id: creative.id, decision: "approved" });
    await step(ads, id, "active", {}, 400);
    await step(ads, id, "active", { reference: "G-1" });
    assert.equal((await one("select campaign from catalog where id=$1", listing.id)).campaign, null, "An outside campaign does not sponsor search");

    await ads.api("ad_entry", { campaign: id, kind: "spend", amount: 600, note: "Week 1" });
    await ads.api("ad_entry", { campaign: id, kind: "spend", amount: 600, note: "Week 2" }, 409);
    await ads.api("ad_entry", { campaign: id, kind: "refund", amount: 700, note: "Too much" }, 409);
    await ads.api("ad_entry", { campaign: id, kind: "adjustment", amount: -100, note: "Typing error" });
    await seller.api("ad_entry", { campaign: id, kind: "spend", amount: 1, note: "x" }, 403);
    await ads.api("ad_result", { campaign: id, day: today, impressions: 10, clicks: 11, source: "Google Ads report" }, 400);
    await ads.api("ad_result", { campaign: id, day: today, impressions: 100, clicks: 7, source: "Google Ads report" });
    const seen = await detail(seller, id);
    assert.deepEqual([seen.campaign.spend, seen.results[0].clicks, seen.results[0].source], [500, 7, "Google Ads report"]);
    await detail(rival, id, 404);
    await detail(sales, id, 403);
    await step(ads, id, "completed", { spend: 800 });
    assert.equal((await detail(ads, id)).campaign.spend, 800);
    await step(seller, id, "cancelled", {}, 409);
  });
  await t.test("a marketplace campaign sponsors search and keeps the short path", async () => {
    const { id } = await request();
    await step(ads, id, "proposed", { proposal: "Top of search" });
    await step(seller, id, "approved");
    await step(ads, id, "active");
    assert.equal((await one("select campaign from catalog where id=$1", listing.id)).campaign, id);
    assert.ok((await seller.api("ads_overview", {})).campaigns.every((c) => c.name.startsWith("supplier")));
    assert.equal((await rival.api("ads_overview", {})).campaigns.length, 0);
    await support.api("ads_overview", {}, 403);
  });
  await t.test("a campaign can be declined, stopped, or ended by time or a removed listing", async () => {
    const live = async (id = listing.id) => {
      const { id: made } = await seller.api("campaign", { listing: id, objective: "x", audience: "x", budget: 100, days: 5 });
      await step(ads, made, "proposed", { proposal: "x" });
      await step(seller, made, "approved");
      await step(ads, made, "active");
      return made;
    };
    const status = async (id) => (await one("select status from campaigns where id=$1", id)).status;
    const { id: refused } = await request();
    await step(ads, refused, "cancelled", {}, 400);
    await step(ads, refused, "cancelled", { reason: "Not suitable" });
    assert.equal((await detail(seller, refused)).campaign.reason, "Not suitable");
    const stopped = await live();
    await step(rival, stopped, "ended", {}, 403);
    await step(seller, stopped, "ended", { reason: "Sold out" });
    await step(ads, stopped, "completed", { spend: 40 });
    assert.deepEqual([(await detail(seller, stopped)).campaign.spend, (await detail(seller, stopped)).campaign.reason], [40, "Sold out"]);
    const late = await live();
    await one("update campaigns set started=now()-interval '6 days' where id=$1", late);
    await one("select end_campaigns()");
    assert.equal(await status(late), "ended");
    const gone = await seller.api("list", { title: "Gone " + randomUUID().slice(0, 6), category: "Physical", details: "Box", price: 10, minimum: 1 });
    const orphan = await live(gone.id);
    await seller.api("remove_listing", { id: gone.id });
    assert.equal(await status(orphan), "ended");
  });
  await t.test("the database refuses a supplier that skips steps or edits money", async () => {
    const { id } = await request();
    const pool = new admin.constructor({ user: "growth_runtime", options: "-c search_path=growth", max: 1 }), db = await pool.connect();
    t.after(async () => {
      db.release(true);
      await pool.end();
    });
    const as = async (who, sql) => {
      const digest = (await one("select digest from sessions where member=$1", who.id)).digest;
      await db.query("begin");
      try {
        await db.query("select set_config('growth.digest',$1,true)", [digest]);
        return (await db.query(sql)).rowCount;
      } finally {
        await db.query("rollback");
      }
    };
    await assert.rejects(as(seller, `update campaigns set status='active' where id=${id}`), /not allowed/);
    await assert.rejects(as(ads, `update campaigns set status='approved' where id=${id}`), /not allowed/);
    await assert.rejects(as(seller, `insert into ad_entries(campaign,kind,amount,actor) values(${id},'budget',5,${seller.id})`), /row-level security/);
    await assert.rejects(as(ads, `insert into ad_entries(campaign,kind,amount,actor) values(${id},'budget',5,${ads.id})`), /row-level security/);
    await assert.rejects(as(ads, "update ad_entries set amount=1"), /permission denied/);
    assert.equal(await as(rival, `update campaigns set reason='x' where id=${id}`), 0);
  });
  await t.test("no outside channel can start by itself", () => {
    for (const code of ["google", "meta", "linkedin"]) assert.throws(() => channels[code].start(), { code: "channel_disabled" });
  });
});
