import { channels } from "./ad-channels.js";
const staff = ({ can, allow }) => allow(can("ads.manage"));
const owner = ({ me, allow }) => allow(me.role === "owner" && me.kind === "supplier" && me.status === "verified");
async function guarded(work, check) {
  try {
    return await work();
  } catch (error) {
    if (error.code === "23514") check(false, 409, error.message.includes("violates") ? "Check the supplied fields" : error.message);
    throw error;
  }
}
const load = async (c, id = c.id()) => {
  const found = await c.one("select * from campaigns where id=$1 for update", id);
  c.allow(found);
  return found;
};
// The caller names the version that it read, so nobody agrees to terms that changed meanwhile.
const seen = (c, campaign) => c.conflict(c.body.version === campaign.version);
const mine = (c, campaign) => {
  owner(c);
  c.allow(campaign.org === c.org);
};
export const advertising = {
  async campaign(c) {
    owner(c);
    const { body, check, one, str, num, org } = c;
    const listing = num("listing"), channel = body.channel ?? "marketplace";
    check(Object.hasOwn(channels, channel), 400, "Choose a channel");
    c.allow(await one("select id from catalog where org=$1 and id=$2", org, listing));
    const saved = await one(
      "insert into campaigns(org,listing,objective,audience,budget,days,channel,region) values($1,$2,$3,$4,$5,$6,$7,$8) returning id",
      org, listing, str("objective"), str("audience"), num("budget"), num("days", 1, 90), channel, body.region ? str("region", 200) : "");
    await c.event("campaign_requested", saved.id);
    return saved;
  },
  // Every status change. SQL checks who can take each step.
  async advance(c) {
    const { body, str, num } = c, status = str("status"), found = await load(c);
    // Both sides can stop a campaign. Every other step belongs to one side.
    const either = ["cancelled", "ended"].includes(status) && c.can("ads.manage");
    if (!either && (["approved", "cancelled", "ended"].includes(status) || (status === "requested" && found.status === "proposed"))) mine(c, found);
    else staff(c);
    seen(c, found);
    const next = { requested: ["proposed", "review"], review: ["proposed", "requested"], proposed: ["approved", "requested"], approved: ["active"], active: ["ended", "completed"], ended: ["completed"] }[found.status] ?? [];
    c.conflict(next.includes(status) || (status === "cancelled" && ["requested", "review", "proposed", "approved"].includes(found.status)));
    if (status === "active") {
      c.conflict(await c.one("select id from catalog where id=$1", found.listing));
      if (found.channel !== "marketplace") {
        c.check(await c.one("select id from ad_creatives where campaign=$1 and state='approved'", found.id), 409, "The customer must approve a creative first");
        c.check(typeof body.reference === "string" && body.reference.trim(), 400, "Enter the campaign reference from the advertising account");
      }
    }
    const offer = found.status === "requested" && ["proposed", "review"].includes(status);
    const back = ["requested", "cancelled", "ended"].includes(status);
    c.check(!either || (typeof body.reason === "string" && body.reason.trim()), 400, "Enter a reason for the customer");
    await guarded(async () => {
      await c.rows(
        `update campaigns set status=$2,proposal=$3,fee=$4,proposed_by=$5,reference=$6,reason=$7,
          started=case when $2='active' then now() else started end,ended=case when $2 in ('ended','completed','cancelled') then coalesce(ended,now()) end where id=$1`,
        found.id, status, offer ? str("proposal") : found.proposal, offer && body.fee !== undefined && body.fee !== "" ? num("fee", 0) : found.fee,
        offer ? c.me.id : found.proposed_by, status === "active" && body.reference ? str("reference", 120) : found.reference, back && body.reason ? str("reason", 300) : status === "completed" ? found.reason : null);
      if (status === "completed" && num("spend", 0, found.budget) > found.spend)
        await c.rows("insert into ad_entries(campaign,kind,amount,note,actor) values($1,'spend',$2,'Final spend',$3)", found.id, body.spend - found.spend, c.me.id);
    }, c.check);
    const name = { active: "activated", requested: "returned", review: "reviewed" }[status] ?? status;
    return c.event("campaign_" + name, found.id);
  },
  async ads_overview(c) {
    const team = c.can("ads.manage");
    if (!team) owner(c);
    const page = Math.min(1000, Math.max(0, Number.isInteger(c.body.page) ? c.body.page : 0));
    const found = await c.rows(
      `select c.id,c.channel,c.status,c.objective,c.audience,c.region,c.budget,c.fee,c.spend,c.days,c.started,c.version,l.title,o.name,
        coalesce(n.leads,0) leads,coalesce(n.qualified,0) qualified
       from campaigns c join listing_labels l on l.id=c.listing join directory o on o.id=c.org left join campaign_counts n on n.campaign=c.id
       where ($1='' or c.status=$1) and ($2 or c.org=$3) order by c.id desc limit 26 offset $4`,
      typeof c.body.status === "string" ? c.body.status : "", team, c.org, page * 25);
    return {
      campaigns: found.slice(0, 25), more: found.length > 25, staff: team,
      channels: Object.entries(channels).map(([code, { name, mode, needs }]) => ({ code, name, mode, needs })),
      listings: team ? [] : await c.rows("select id,title from catalog where org=$1 order by id", c.org),
    };
  },
  async ad_detail(c) {
    if (!c.can("ads.manage")) owner(c);
    const campaign = await c.one("select c.*,l.title,o.name from campaigns c join listing_labels l on l.id=c.listing join directory o on o.id=c.org where c.id=$1", c.id());
    c.check(campaign, 404, "Campaign unavailable");
    const { rows } = c, id = campaign.id;
    return {
      campaign: { ...campaign, can_review: campaign.status === "review" && c.can("ads.manage") && campaign.proposed_by !== c.me.id },
      creatives: await rows("select id,headline,body,state,reason,created from ad_creatives where campaign=$1 order by id desc limit 50", id),
      entries: await rows("select id,kind,amount,note,created from ad_entries where campaign=$1 order by id desc limit 100", id),
      results: await rows("select day::text,impressions,clicks,source from ad_results where campaign=$1 order by day desc limit 90", id),
      steps: await rows("select status,note,at from campaign_steps where campaign=$1 order by id desc limit 50", id),
      leads: (await c.one("select leads,qualified from campaign_counts where campaign=$1", id)) ?? { leads: 0, qualified: 0 },
    };
  },
  async ad_creative(c) {
    staff(c);
    const campaign = await load(c, c.num("campaign"));
    c.conflict(["requested", "review", "proposed", "approved", "active"].includes(campaign.status));
    const saved = await c.one("insert into ad_creatives(campaign,headline,body,author) values($1,$2,$3,$4) returning id", campaign.id, c.str("headline", 90), c.str("body", 300), c.me.id);
    await c.event("creative_added", saved.id);
    return saved;
  },
  async ad_creative_decide(c) {
    owner(c);
    c.check(["approved", "rejected"].includes(c.body.decision));
    c.conflict(await c.one("update ad_creatives set state=$2,reason=$3 where id=$1 and state='draft' returning id", c.id(), c.body.decision, c.body.decision === "rejected" ? c.str("reason", 300) : null));
    return c.event("creative_" + c.body.decision, c.id());
  },
  async ad_entry(c) {
    staff(c);
    c.check(["spend", "refund", "adjustment"].includes(c.body.kind) && Number.isInteger(c.body.amount), 400, "Check the kind and amount");
    const campaign = await load(c, c.num("campaign"));
    const saved = await guarded(() => c.one("insert into ad_entries(campaign,kind,amount,note,actor) values($1,$2,$3,$4,$5) returning id", campaign.id, c.body.kind, c.body.amount, c.str("note", 300), c.me.id), c.check);
    await c.event("ad_" + c.body.kind, saved.id);
    return saved;
  },
  // Staff copy these numbers from the advertising account. The source is required and shown.
  async ad_result(c) {
    staff(c);
    const campaign = await load(c, c.num("campaign")), day = c.str("day", 10);
    c.conflict(["active", "ended", "completed"].includes(campaign.status));
    c.check(/^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)), 400, "Check the date");
    const inside = await c.one("select $2::date between (started at time zone 'Asia/Kolkata')::date and (now() at time zone 'Asia/Kolkata')::date ok from campaigns where id=$1", campaign.id, day);
    c.check(inside?.ok, 400, "Choose a date between the start of the campaign and today");
    const impressions = c.num("impressions", 0), clicks = c.num("clicks", 0, impressions);
    await c.rows(
      `insert into ad_results(campaign,day,impressions,clicks,source,actor) values($1,$2,$3,$4,$5,$6)
       on conflict(campaign,day) do update set impressions=excluded.impressions,clicks=excluded.clicks,source=excluded.source,actor=excluded.actor,updated=now()`,
      campaign.id, day, impressions, clicks, c.str("source", 200), c.me.id);
    return c.event("ad_result_recorded", campaign.id);
  },
};
