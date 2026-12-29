import { readCheckout } from "./provider-api.js";
import { plans, effective } from "./db.js";
const reviewQueue = `select o.id,o.name,o.kind,o.status,o.city,${effective} plan,o.suspension_reason,r.evidence,r.reason,r.version,r.confirmed,r.submitted from organizations o left join reviews r on r.org=o.id`;
export async function readState(rows, user, query) {
  const me = user || null,
    org = me?.org,
    admin = me?.role === "admin",
    ads = me?.role === "ads",
    can = (permission) => admin || Boolean(me?.permissions?.includes(permission)),
    supplier = me?.kind === "supplier" && me.status === "verified";
  const feeds = {};
  async function feed(name, sql, ...args) {
    const raw = query[name + "Cursor"];
    const quote = name === "quotes";
    let cursor;
    try {
      if (typeof raw === "string" && raw.length <= 160) {
        const parsed = JSON.parse(Buffer.from(raw, "base64url").toString());
        if (
          Array.isArray(parsed) &&
          parsed.length === (quote ? 2 : 1) &&
          parsed.every(
            (n) => Number.isSafeInteger(n) && n >= 0 && n <= 2147483647,
          )
        )
          cursor = parsed;
      }
    } catch {
      /* Invalid cursors restart this feed. */
    }
    const offset = args.length;
    const predicate = cursor
      ? quote
        ? `(total,id)>($${offset + 1},$${offset + 2})`
        : `id<$${offset + 1}`
      : "true";
    const result = await rows(
      `select * from (${sql}) feed where ${predicate} order by ${quote ? "total,id" : "id desc"} limit 26`,
      ...args,
      ...(cursor || []),
    );
    const items = result.slice(0, 25),
      last = items.at(-1);
    feeds[name] = {
      more: result.length > 25,
      next:
        result.length > 25
          ? Buffer.from(
              JSON.stringify(quote ? [last.total, last.id] : [last.id]),
            ).toString("base64url")
          : null,
      partial: true,
      limit: 25,
    };
    return items;
  }
  const page = Math.min(10000, Math.max(0, parseInt(query.page) || 0));
  // Unknown filter values fall back to "no filter".
  const digits = (value) => (/^[0-9]{1,9}$/.test(value) ? Number(value) : 0);
  const order = { price: "l.price,l.id desc", newest: "l.id desc" };
  const sorting = Object.hasOwn(order, String(query.sort)) ? order[query.sort] : "sponsored desc,l.id desc";
  const listings = await rows(
    // The inner query picks one page. Ratings, photos and detail are then read for those rows only.
    `select l.id,l.org,l.title,l.category,l.details,l.price,l.minimum,l.visible,l.campaign,d.sku,d.lead_days,d.stock,d.billing_unit,d.demo,
 l.name,l.bio,l.city,l.sponsored,image_version(l.id) image,s.average rating,s.total ratings,
  exists(select from leads own where own.listing=l.id and own.buyer=$10) asked from (
 select l.*,o.name,o.bio,o.city,l.campaign is not null sponsored from catalog l join directory o on o.id=l.org
 where l.visible and concat_ws(' ',l.title,l.details,l.category,o.name,o.city) ilike '%'||$1||'%' and ($2='' or l.category=$2) and ($3=0 or l.org=$3)
 and ($5='' or lower(o.city)=lower($5)) and ($6=0 or l.price<=$6) and ($7=0 or l.minimum<=$7)
 and ($8='' or l.id in (select x.id from catalog_details x where x.stock=$8)) and ($9=0 or l.org in (select x.id from directory x where (select average from supplier_score(x.id))>=$9))
 order by ${sorting} limit 13 offset $4) l join catalog_details d on d.id=l.id cross join lateral supplier_score(l.org) s order by ${sorting}`,
    String(query.q || "").slice(0, 100),
    String(query.category || ""),
    digits(query.store),
    page * 12,
    String(query.city || "").replaceAll("\0", "").trim().slice(0, 60),
    digits(query.maxPrice),
    digits(query.maxMinimum),
    ["in_stock", "made_to_order", "out_of_stock"].includes(query.stock) ? query.stock : "",
    /^[1-5]$/.test(query.rating) ? Number(query.rating) : 0,
    me?.kind === "buyer" ? org : null,
  );
  // A supplier without a visible listing still has a storefront.
  const store = digits(query.store) ? (await rows("select id,name,city,bio from directory where id=$1 and has_storefront(id)", digits(query.store)))[0] || null : null;
  const base = {
    me,
    listings: listings.slice(0, 12),
    more: listings.length > 12,
    store,
    plans,
    checkout: await readCheckout(rows, me),
  };
  // Billing staff see which business, plan and payment each request is about.
  if (admin && base.checkout.requests.length) {
    const about = await rows(
      `select r.id,o.name business,i.plan,s.payment_id,s.amountminor from provider_reviews r join organizations o on o.id=r.org join provider_intents i on i.id=r.intent
 left join lateral (select payment_id,amountminor from provider_settlements s where s.intent=r.intent and (r.payment_id is null or s.payment_id=r.payment_id) order by s.created desc limit 1) s on true where r.id=any($1)`,
      base.checkout.requests.map((r) => r.id),
    );
    base.checkout.requests = base.checkout.requests.map((r) => {
      const found = about.find((a) => a.id === r.id);
      return { ...r, business: found?.business, plan: found?.plan, payment: found?.payment_id ? { id: found.payment_id, amountminor: found.amountminor } : null };
    });
  }
  if (!me) return base;
  const review = (
    await rows(
      "select version,reason,submitted,decided,confirmed from reviews where org=$1",
      org,
    )
  )[0];
  const summarySql = supplier
    ? `select (select count(*)::int from listings where org=$1 and removed is null) "Listings",
 (select count(*)::int from leads x join listings l on l.id=x.listing where l.org=$1) "Inquiries",
 (select count(*)::int from leads x join listings l on l.id=x.listing where l.org=$1 and x.qualified) "Qualified leads",
 (select count(*)::int from quotes where supplier=$1) "Quotations sent",
 (select count(*)::int from orders p join quotes q on q.id=p.quote where q.supplier=$1 and p.status<>'cancelled') "Orders won",
 (select coalesce(sum(q.total),0)::bigint from orders p join quotes q on q.id=p.quote where q.supplier=$1 and p.status<>'cancelled') "Order value"`
    : `select (select count(*)::int from leads where buyer=$1) "Inquiries",
 (select count(*)::int from requests where buyer=$1) "Requests",
 (select count(*)::int from requests where buyer=$1 and status='open' and expires>now()) "Open requests",
 (select count(*)::int from quotes q join requests r on r.id=q.request where r.buyer=$1) "Quotations received",
 (select count(*)::int from orders p join requests r on r.id=p.request where r.buyer=$1 and p.status<>'cancelled') "Orders placed",
 (select coalesce(sum(q.total),0)::bigint from orders p join quotes q on q.id=p.quote join requests r on r.id=p.request where r.buyer=$1 and p.status<>'cancelled') "Order value"`;
  const summary =
    me.status === "verified" && (supplier || me.kind === "buyer")
      ? (await rows(summarySql, org))[0]
      : null;
  const saved =
    me.kind === "buyer" && me.status === "verified"
      ? await rows("select s.supplier id,d.name,d.city from saved_suppliers s join directory d on d.id=s.supplier where s.org=$1 order by d.name limit 100", org)
      : [];
  const state = {
    ...base,
    saved,
    summary,
    review,
    // Why the business is suspended, and the state of a closure request.
    account: me.kind === "platform" ? null : (await rows("select account_state() state"))[0]?.state ?? null,
    invitations:
      me.role === "owner"
        ? await feed(
            "invitations",
            "select id,email,expires,accepted,revoked from invitations where org=$1 order by id desc",
            org,
          )
        : [],
    mine: supplier
      ? await feed(
          "mine",
          `select m.*,m.id in(select id from catalog) published,case when m.held and not m.visible then 'held' when not m.visible then 'archived' when m.id in(select id from catalog) then 'live' else 'over_limit' end state from listings m where org=$1 and removed is null order by id desc`,
          org,
        )
      : [],
    leads: await feed(
      "leads",
      `select d.*,l.title,l.category,o.name,o.suspended,contact_email(d.id) email,(select t.id from threads t where t.lead=d.id) thread from leads d join listing_labels l on d.listing=l.id join partners o on o.id=case when d.buyer=$1 then l.org else d.buyer end where d.buyer=$1 or l.org=$1 order by d.id desc`,
      org,
    ),
    requests: await feed(
      "requests",
      "select r.*,o.name,o.suspended,exists(select from quotes own where own.request=r.id and own.supplier=$1) has_quote,exists(select from request_invites i where i.request=r.id and i.supplier=$1) invited,exists(select from request_declines x where x.request=r.id and x.supplier=$1) declined,r.needed::text needed,case when r.status='open' and r.expires<=now() then 'expired' else r.status end status from requests r join partners o on r.buyer=o.id where buyer=$1 or ($2 and (r.status='open' or exists(select from quotes where request=r.id and supplier=$1))) order by id desc",
      org,
      supplier,
    ),
    quotes: await feed(
      "quotes",
      "select q.*,o.name,o.suspended from quotes q join requests r on r.id=q.request join partners o on o.id=q.supplier where (supplier=$1 or buyer=$1) and ($2=0 or q.request=$2) order by total",
      org,
      /^[0-9]{1,9}$/.test(query.quotesRequest)
        ? Number(query.quotesRequest)
        : 0,
    ),
    notifications: await feed(
      "notifications",
      "select id,kind,subject,body,page,target,created,read from notifications where org=$1 order by id desc",
      org,
    ),
    // "Mark all read" on an older page covers the newer notices too, but nothing that arrives later.
    newestNotice: (await rows("select max(id)::int n from notifications where org=$1", org))[0]?.n ?? 0,
    unread: (
      await rows(
        "select count(*)::int n from notifications where org=$1 and read is null",
        org,
      )
    )[0]?.n ?? 0,
    orders: await feed(
      "orders",
      "select p.*,q.total,t.title,t.quantity,t.freight,t.terms,t.lead_days,q.supplier,o.name,o.suspended,(select comment from supplier_ratings g where g.order_id=p.id) comment,p.cancel_by=$1 cancel_mine,(select stars from supplier_ratings g where g.order_id=p.id) stars from orders p join quotes q on p.quote=q.id join requests r on r.id=p.request join order_terms t on t.order_id=p.id join partners o on o.id=case when r.buyer=$1 then q.supplier else r.buyer end where q.supplier=$1 or r.buyer=$1 order by p.id desc",
      org,
    ),
    campaigns: await feed(
      "campaigns",
      `select c.*,l.title,o.name,coalesce(d.leads,0) leads,coalesce(d.qualified,0) qualified from campaigns c join listing_labels l on c.listing=l.id join directory o on o.id=c.org left join campaign_counts d on d.campaign=c.id where c.org=$1 or $2 order by c.id desc`,
      org,
      ads || admin,
    ),
    payments:
      me.role === "owner" || can("billing.read")
        ? await feed(
            "payments",
            "select * from payments where org=$1 or $2 order by id desc",
            org,
            can("billing.read"),
          )
        : [],
    // Row security returns the review columns only to staff who verify businesses.
    // Waiting businesses come first, the oldest on top. The feed after them holds all other businesses.
    organizations: can("accounts.read")
      ? [...(query.organizationsCursor ? [] : await rows(`${reviewQueue} where o.kind!='platform' and o.status='pending' and not o.unconfirmed order by r.submitted nulls last,o.id limit 100`)), ...(await feed(
          "organizations",
          `${reviewQueue} where o.kind!='platform' and o.status!='pending' order by o.id desc`,
        ))]
      : [],
    // The event counts in the second part need audit access. Row security leaves them out otherwise.
    site: can("analytics.read")
      ? await rows(`select name,sum(total)::int total from site_totals where day>current_date-30 group by name
          union all select case action when 'user_registered' then 'signup_completed' else action end,count(*)::int
          from events where action in ('user_registered','subscription_started') and created>now()-interval '30 days' group by action
          order by name`)
      : [],
    events: can("audit.read")
      ? await feed("events", "select * from events order by id desc")
      : [],
  };
  const shown = state.leads.map((l) => l.id);
  if (shown.length) {
    const messages = await rows("select id,lead,sender,body,created from messages where lead=any($1) order by id desc limit 200", shown);
    const deals = supplier ? await rows("select id,lead,stage from deals where lead=any($1)", shown) : [];
    state.leads = state.leads.map((l) => ({
      ...l,
      messages: messages.filter((m) => m.lead === l.id).reverse(),
      deal: deals.find((t) => t.lead === l.id) || null,
    }));
  }
  return { ...state, feeds };
}
