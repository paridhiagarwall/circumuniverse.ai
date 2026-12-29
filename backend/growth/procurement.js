// Requests, quotations and orders. SQL decides which step is allowed. These commands check the input and the caller.
import { within } from "./limits.js";
const categories = ["Physical", "Digital", "SaaS", "Service"];
const PAGE = 20, MAX = 2147483647;
const seller = ({ me, allow }) => allow(me.kind === "supplier" && me.status === "verified" && ["owner", "sales"].includes(me.role));
const buyer = ({ me, allow }) => allow(me.kind === "buyer" && me.status === "verified");
export const trader = ({ me, allow }) => allow(me.status === "verified" && (me.kind === "buyer" || (me.kind === "supplier" && ["owner", "sales"].includes(me.role))));
const blank = (v) => v === undefined || v === null || v === "";
export const pageOf = (v) => Math.min(1000, Math.max(0, Number.isInteger(v) ? v : 0));
// A database rule becomes the sentence that the person reads.
export async function guarded(work, c) {
  try {
    return await work();
  } catch (error) {
    if (error.code === "42501" && error.message === "Access denied") c.allow(false);
    if (error.code === "23514") c.check(false, 409, error.message.includes("violates") ? "Check the supplied fields" : error.message);
    throw error;
  }
}
const optional = (c, key, read) => (blank(c.body[key]) ? null : read(key));
function readRequest(c) {
  const { body, check } = c, category = body.category || null, needed = body.needed || null, list = body.specs ?? [];
  check(category === null || categories.includes(category), 400, "Check the category");
  const time = typeof needed === "string" && /^\d{4}-\d\d-\d\d$/.test(needed) ? Date.parse(needed) : NaN;
  check(needed === null || (!Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === needed), 400, "Check the needed-by date");
  check(needed === null || needed >= new Date().toISOString().slice(0, 10), 400, "The needed-by date is in the past");
  const fits = (v, max) => typeof v === "string" && v.trim() && v.trim().length <= max && !v.includes("\0");
  check(Array.isArray(list) && list.length <= 10 && list.every((s) => fits(s?.name, 40) && fits(s?.value, 120)), 400, "Add up to 10 specifications, each with a name and a value");
  const specs = list.map((s) => ({ name: s.name.trim(), value: s.value.trim() }));
  check(new Set(specs.map((s) => s.name.toLowerCase())).size === specs.length, 400, "Use each specification name once");
  return [c.str("title"), c.num("qty"), category, optional(c, "city", (k) => c.str(k, 60)), needed, JSON.stringify(specs), optional(c, "notes", (k) => c.str(k, 1000))];
}
async function invite(c, request) {
  const { suppliers = [] } = c.body, listing = optional(c, "listing", c.num);
  c.check(Array.isArray(suppliers) && suppliers.length <= 10 && suppliers.every((n) => Number.isInteger(n) && n > 0 && n <= MAX), 400, "Invite up to 10 suppliers");
  if (!suppliers.length && listing === null) return 0;
  const { n } = await guarded(() => c.one("select invite_suppliers($1,$2,$3) n", request, suppliers, listing), c);
  c.check(n !== null, 404, "Request unavailable");
  return n;
}
const readOffer = (c) => {
  const total = c.num("total");
  return [total, c.str("terms"), c.num("days", 1, 90), c.body.freight === undefined ? 0 : c.num("freight", 0, total),
    optional(c, "lead_days", (k) => c.num(k, 0, 365)), optional(c, "minimum", c.num), optional(c, "note", (k) => c.str(k, 500))];
};
// Locks the request. A supplier that read an older text is told to look again.
async function lockRequest(c) {
  const id = c.num("request");
  c.conflict(await c.one("select 1 where lock_request($1)", id));
  if (c.body.version !== undefined) c.conflict((await c.one("select version from requests where id=$1", id)).version === c.body.version);
  return id;
}
const effective = "case when r.status='open' and r.expires<=now() then 'expired' else r.status end";
const lines = "r.id,r.title,r.qty,r.category,r.city,r.needed::text,r.specs,r.notes,r.expires,r.revision,r.version,r.reason,r.lead,r.private_to is not null private," + effective + " status";
async function step(c, name, event, reason = null) {
  trader(c);
  const { status } = await guarded(() => c.one("select order_step($1,$2,$3) status", c.id(), name, reason), c);
  c.check(status, 404, "Order unavailable");
  await c.event(event, c.id());
  return { ok: true, status };
}

export const procurement = {
  async rfq(c) {
    buyer(c);
    // One request can notify 500 suppliers.
    c.check(await within(c.rows, "rfq", c.org, 100, 86400), 429, "You can publish 100 requests in one day. Try again tomorrow.");
    const r = await guarded(async () => c.one(
      "insert into requests(buyer,title,qty,category,city,needed,specs,notes,expires) values($1,$2,$3,$4,$5,$6,$7,$8,now()+$9*interval '1 day') returning id",
      c.org, ...readRequest(c), c.body.days === undefined ? 30 : c.num("days", 1, 90)), c);
    await invite(c, r.id);
    await c.event("rfq_created", r.id);
    return r;
  },
  async rfq_edit(c) {
    buyer(c);
    const days = optional(c, "days", (k) => c.num(k, 1, 90));
    const saved = await guarded(() => c.one(
      `update requests set title=$3,qty=$4,category=$5,city=$6,needed=$7,specs=$8,notes=$9,expires=case when $10::int is null then expires else now()+$10*interval '1 day' end
       where id=$1 and buyer=$2 and version=$11 and status='open' and expires>clock_timestamp() returning revision,version`, c.id(), c.org, ...readRequest(c), days, c.num("version")), c);
    c.conflict(saved);
    await c.event("rfq_edited", c.id());
    return { id: c.id(), ...saved };
  },
  async rfq_cancel(c) {
    buyer(c);
    c.conflict(await guarded(() => c.one("update requests set status='cancelled',reason=$3 where id=$1 and buyer=$2 and status='open' and expires>clock_timestamp() returning id", c.id(), c.org, c.str("reason")), c));
    return c.event("rfq_cancelled", c.id());
  },
  async rfq_invite(c) {
    buyer(c);
    const added = await invite(c, c.id());
    await c.event("rfq_invited", c.id());
    return { ok: true, added };
  },
  async rfq_matches(c) {
    buyer(c);
    c.check(await c.one("select id from requests where id=$1 and buyer=$2", c.id(), c.org), 404, "Request unavailable");
    return { matches: await c.rows("select * from request_matches($1)", c.id()) };
  },
  async rfq_list(c) {
    buyer(c);
    const status = ["open", "expired", "ordered", "cancelled"].includes(c.body.status) ? c.body.status : "";
    const found = await c.rows(
      `select * from (select ${lines},(select count(*)::int from quotes q where q.request=r.id) quotes,(select o.status from orders o where o.request=r.id) order_status,
        (select count(*)::int from quotes q where q.request=r.id and q.status='active' and q.request_revision<r.revision) waiting from requests r where r.buyer=$1) x
       where $2='' or status=$2 order by id desc limit ${PAGE + 1} offset $3`, c.org, status, pageOf(c.body.page) * PAGE);
    const counts = await c.rows(`select ${effective} status,count(*)::int n from requests r where r.buyer=$1 group by 1`, c.org);
    return { requests: found.slice(0, PAGE), more: found.length > PAGE, counts: Object.fromEntries(counts.map((x) => [x.status, x.n])) };
  },
  // Row security decides what each side receives: a supplier sees its own quotation and invitation only.
  async rfq_detail(c) {
    trader(c);
    const { rows, me } = c;
    const request = await c.one(`select ${lines},r.buyer,d.name,d.suspended from requests r join partners d on d.id=r.buyer where r.id=$1`, c.id());
    c.check(request, 404, "Request unavailable");
    const quotes = await rows(
      `select q.id,q.supplier,d.name,d.city,d.suspended,q.total,q.freight,q.terms,q.expires,q.expires<=now() expired,q.lead_days,q.minimum,q.note,q.revision,q.status,q.reason,q.final,
        q.request_revision,s.average rating,s.total ratings from quotes q join partners d on d.id=q.supplier cross join lateral supplier_score(q.supplier) s where q.request=$1 order by q.total,q.id`, request.id);
    return {
      request, quotes,
      revisions: await rows("select revision,title,qty,category,city,needed::text,specs,notes,replaced from request_revisions where request=$1 order by revision desc", request.id),
      history: await rows("select v.quote,v.revision,v.total,v.freight,v.terms,v.lead_days,v.minimum,v.note,v.replaced from quote_revisions v join quotes q on q.id=v.quote where q.request=$1 order by v.quote,v.revision desc", request.id),
      invites: await rows("select i.supplier,d.name,i.listing,x.created declined,x.reason from request_invites i left join partners d on d.id=i.supplier left join request_declines x on x.request=i.request and x.supplier=i.supplier where i.request=$1 order by i.created,i.supplier", request.id),
      declined: me.kind === "supplier" && Boolean(await c.one("select 1 from request_declines where request=$1 and supplier=$2", request.id, c.org)),
      order: (await c.one("select id,status from orders where request=$1", request.id)) ?? null,
    };
  },
  async rfq_open(c) {
    seller(c);
    const page = pageOf(c.body.page), only = c.body.matching === true;
    const found = await c.rows(
      `select ${lines},d.name,m.reasons,l.title product,exists(select from request_invites i where i.request=r.id and i.supplier=$1) invited
       from requests r join directory d on d.id=r.buyer left join my_matches() m on m.request=r.id left join catalog l on l.id=m.listing
       where r.status='open' and r.expires>now() and not exists(select from quotes q where q.request=r.id and q.supplier=$1)
        and not exists(select from request_declines x where x.request=r.id and x.supplier=$1)
        and (not $2 or m.request is not null or exists(select from request_invites i where i.request=r.id and i.supplier=$1))
       order by invited desc,m.score desc nulls last,r.id desc limit ${PAGE + 1} offset $3`, c.org, only, page * PAGE);
    return { requests: found.slice(0, PAGE), more: found.length > PAGE };
  },
  async quote_list(c) {
    seller(c);
    const found = await c.rows(
      `select q.id,q.request,r.title,d.name,q.total,q.revision,q.expires,q.status,r.status='open' and r.expires>now() and q.status='active' and q.request_revision<r.revision waiting
       from quotes q join requests r on r.id=q.request join partners d on d.id=r.buyer where q.supplier=$1 order by q.id desc limit ${PAGE + 1} offset $2`, c.org, pageOf(c.body.page) * PAGE);
    return { quotes: found.slice(0, PAGE), more: found.length > PAGE };
  },
  async quote(c) {
    seller(c);
    const request = await lockRequest(c), [total, terms, days, ...rest] = readOffer(c);
    const q = await guarded(() => c.one(
      "insert into quotes(request,supplier,total,terms,expires,freight,lead_days,minimum,note) values($1,$2,$3,$4,now()+$5*interval '1 day',$6,$7,$8,$9) returning id",
      request, c.org, total, terms, days, ...rest), c);
    await c.event("quotation_submitted", q.id);
    return q;
  },
  async revise_quote(c) {
    seller(c);
    const request = await lockRequest(c), offer = readOffer(c);
    const q = await guarded(() => c.one(
      `update quotes set total=$3,terms=$4,expires=now()+$5*interval '1 day',freight=$6,lead_days=$7,minimum=$8,note=$9,revision=revision+1
       where request=$1 and supplier=$2 returning id`, request, c.org, ...offer), c);
    c.conflict(q);
    await c.event("quotation_revised", q.id);
    return q;
  },
  async quote_confirm(c) {
    seller(c);
    const request = await lockRequest(c);
    const q = await guarded(() => c.one("update quotes set request_revision=$3 where request=$1 and supplier=$2 returning id", request, c.org, c.num("request_revision")), c);
    c.conflict(q);
    await c.event("quotation_confirmed", q.id);
    return q;
  },
  async quote_decline(c) {
    seller(c);
    const { ok } = await guarded(async () => c.one("select decline_request($1,$2) ok", c.num("request"), optional(c, "reason", c.str)), c);
    c.conflict(ok);
    return c.event("quotation_declined", c.body.request);
  },
  async quote_reject(c) {
    buyer(c);
    c.allow(await c.one("select q.id from quotes q join requests r on r.id=q.request where q.id=$1 and r.buyer=$2", c.id(), c.org));
    c.conflict((await c.one("select reject_quote($1,$2,$3) ok", c.id(), c.num("revision"), c.str("reason", 250))).ok);
    return c.event("quotation_rejected", c.id());
  },
  async quote_withdraw(c) {
    seller(c);
    const { q } = await guarded(async () => c.one("select withdraw_quote($1,$2) q", c.num("request"), optional(c, "reason", (k) => c.str(k, 250))), c);
    c.conflict(q);
    return c.event("quotation_withdrawn", q);
  },
  // A private offer for the buyer who asked. The deal of the inquiry carries it.
  async quote_inquiry(c) {
    seller(c);
    const offer = readOffer(c);
    const { id: request } = await guarded(async () => c.one("select request_from_lead($1,$2,$3,$4) id", c.num("lead"), c.num("qty"), optional(c, "title", c.str), offer[2]), c);
    c.check(request, 404, "Inquiry unavailable");
    const [total, terms, days, ...rest] = offer;
    const q = await guarded(() => c.one("insert into quotes(request,supplier,total,terms,expires,freight,lead_days,minimum,note) values($1,$2,$3,$4,now()+$5*interval '1 day',$6,$7,$8,$9) returning id",
      request, c.org, total, terms, days, ...rest), c);
    await c.event("quotation_submitted", q.id);
    return { id: q.id, request };
  },
  async lead(c) {
    buyer(c);
    const { one, body } = c;
    c.check(body.consent === true, 400, "Confirm sharing your email with this supplier");
    const item = await one("select id,campaign from catalog where id=$1", c.num("listing"));
    c.conflict(item);
    if (body.campaign != null) c.conflict(c.num("campaign") === item.campaign);
    const note = c.str("note");
    const lead = await one("insert into leads(buyer,listing,note,campaign,contact,consent_at) values($1,$2,$3,$4,$5,now()) on conflict(buyer,listing) do nothing returning id", c.org, item.id, note, body.campaign ?? null, c.me.id);
    if (lead) {
      await c.event("inquiry_submitted", lead.id);
      await c.event("lead_created", lead.id);
      return lead;
    }
    // One conversation for each product. A new need continues it.
    const { id } = await one("select id from leads where buyer=$1 and listing=$2", c.org, item.id);
    await c.rows("insert into messages(lead,sender,body) values($1,$2,$3)", id, c.org, note);
    await c.event("message_sent", id);
    return { id, continued: true };
  },
  async rate(c) {
    buyer(c);
    const comment = c.body.comment ?? "";
    c.check(typeof comment === "string" && comment.length <= 500 && !comment.includes("\0"), 400, "Check comment");
    c.conflict(await guarded(() => c.one(
      `insert into supplier_ratings(order_id,buyer,supplier,stars,comment) select p.id,r.buyer,q.supplier,$3,$4 from orders p join requests r on r.id=p.request join quotes q on q.id=p.quote
       where p.id=$1 and r.buyer=$2 returning order_id`, c.id(), c.org, c.num("stars", 1, 5), comment.trim()), c));
    return c.event("supplier_rated", c.id());
  },
  async accept(c) {
    buyer(c);
    const { one, body, org } = c, id = c.id();
    const q = await one("select q.request from quotes q join requests r on r.id=q.request where q.id=$1 and r.buyer=$2", id, org);
    c.allow(q);
    const locked = await guarded(() => one("update requests set status='ordered' where id=$1 and status='open' and expires>clock_timestamp() returning id", q.request), c);
    c.check(locked, 409, "This request is closed or expired");
    // The request row is now locked. A revised price must not be accepted unseen.
    const current = (await one("select revision from quotes where id=$1", id)).revision;
    c.conflict(current === 1 ? (body.revision ?? 1) === 1 : body.revision === current);
    const order = await guarded(() => one("insert into orders(request,quote) values($1,$2) returning id", q.request, id), c);
    await c.event("quotation_accepted", id);
    await c.event("order_created", order.id);
    return order;
  },
  async order_list(c) {
    trader(c);
    const status = ["placed", "confirmed", "dispatched", "delivered", "closed", "cancelled"].includes(c.body.status) ? c.body.status : "";
    const found = await c.rows(
      `select p.id,p.status,p.created,p.cancel_by,t.title,t.quantity,t.total,t.buyer_name,t.supplier_name from orders p join order_terms t on t.order_id=p.id
       where $1='' or p.status=$1 order by p.id desc limit ${PAGE + 1} offset $2`, status, pageOf(c.body.page) * PAGE);
    return { orders: found.slice(0, PAGE), more: found.length > PAGE };
  },
  async order_detail(c) {
    trader(c);
    const order = await c.one("select p.*,order_side(p.id) side,p.cancel_by=$2 cancel_mine from orders p where p.id=$1", c.id(), c.org);
    c.check(order?.side, 404, "Order unavailable");
    const other = await c.one("select id,name,suspended from partners where id=(select case $2 when 'buyer' then q.supplier else r.buyer end from orders p join requests r on r.id=p.request join quotes q on q.id=p.quote where p.id=$1)", order.id, order.side);
    const talk = await c.one("select t.id from threads t join requests r on r.id=$1 where t.lead=r.lead or (t.request=r.id and t.supplier=(select supplier from quotes where id=$2)) limit 1", order.request, order.quote);
    return {
      order, other, thread: talk?.id ?? null,
      rating: (await c.one("select stars,comment,created from supplier_ratings where order_id=$1", order.id)) ?? null,
      terms: await c.one("select *,needed::text from order_terms where order_id=$1", order.id),
      history: await c.rows("select * from order_log($1)", order.id),
    };
  },
  order_confirm: (c) => step(c, "confirm", "order_confirmed"),
  order_dispatch: (c) => step(c, "dispatch", "order_dispatched"),
  order_deliver: (c) => step(c, "deliver", "order_delivered"),
  order_close: (c) => step(c, "close", "order_closed"),
  order_cancel: async (c) => step(c, "cancel", "order_cancel_requested", c.str("reason")),
  order_problem: async (c) => step(c, "problem", "order_problem_reported", c.str("note", 1000)),
  async order_cancel_answer(c) {
    c.check(typeof c.body.agree === "boolean");
    return step(c, c.body.agree ? "agree" : "refuse", c.body.agree ? "order_cancel_agreed" : "order_cancel_refused");
  },
  async viewed_product(c) {
    buyer(c);
    c.check(await c.one("select id from catalog where id=$1", c.id()), 404, "Product unavailable");
    await c.rows("insert into viewed_products(org,listing) values($1,$2) on conflict(org,listing) do update set at=clock_timestamp()", c.org, c.id());
    await c.rows("delete from viewed_products where org=$1 and listing not in (select listing from viewed_products where org=$1 order by at desc,listing desc limit 20)", c.org);
    return { ok: true };
  },
  async viewed_products(c) {
    buyer(c);
    return {
      products: await c.rows(
        `select l.id,l.title,l.category,l.price,l.minimum,l.org,d.name,d.city,v.at from viewed_products v join catalog l on l.id=v.listing join directory d on d.id=l.org
         where v.org=$1 order by v.at desc,v.listing desc limit 20`, c.org),
    };
  },
};
