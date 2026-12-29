// Conversations and notice choices. Row security limits every query to the two businesses of a conversation.
import { guarded, pageOf, trader } from "./procurement.js";
const PAGE = 20, MESSAGES = 30;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const unread = "(select count(*)::int from messages m where m.thread=t.id and m.sender<>$1 and m.id>coalesce((select last from thread_reads x where x.thread=t.id and x.member=$2),0))";
const topic = "left join leads d on d.id=t.lead left join listing_labels l on l.id=d.listing left join requests r on r.id=t.request join partners o on o.id=case when t.buyer=$1 then t.supplier else t.buyer end";
// Notice kinds, who receives them, and whether a person can hide them.
export const noticeKinds = [
  ["inquiry", "New inquiries", "supplier"], ["request", "Requests that match or invite you", "supplier"], ["request", "Suppliers that will not quote", "buyer"], ["quote", "Quotations and decisions"], ["message", "Messages"],
  ["campaign", "Campaign progress", "supplier"], ["team", "Team changes", "supplier"], ["verification", "Verification decisions"], ["guidance", "Tips and reminders"],
  ["order", "Orders", null, true], ["billing", "Payments and renewals", "supplier", true], ["security", "Account security", null, true],
];
async function send(c, thread) {
  const { body, check, one } = c, ids = body.files ?? [], key = body.key ?? null;
  check(Array.isArray(ids) && ids.length <= 3 && new Set(ids).size === ids.length && ids.every((id) => typeof id === "string" && uuid.test(id)), 400, "Attach up to 3 files");
  check(key === null || (typeof key === "string" && uuid.test(key)), 400, "Check key");
  const text = ids.length && !String(body.body ?? "").trim() ? "Sent " + (ids.length === 1 ? "a file" : ids.length + " files") : c.str("body", 1000);
  const { suspended } = await one(`select o.suspended from threads t ${topic} where t.id=$2`, c.org, thread);
  check(!suspended, 409, "This business is suspended and cannot receive messages");
  const message = await one("insert into messages(thread,sender,body,key) values($1,$2,$3,$4) on conflict(thread,sender,key) where key is not null do nothing returning id", thread, c.org, text, key);
  // The same key means the same message, so a retry after a lost answer adds nothing.
  if (!message) return { thread, ...(await one("select id from messages where thread=$1 and sender=$2 and key=$3", thread, c.org, key)) };
  if (ids.length) {
    const sent = await guarded(() => c.rows("update files set message=$1 where id=any($2::uuid[]) and purpose='message' and message is null returning id", message.id, ids), c);
    check(sent.length === ids.length, 409, "A file is no longer available. Attach it again.");
  }
  await c.event("message_sent", thread);
  return { thread, ...message };
}
async function find(c) {
  const thread = await c.one("select id,buyer,supplier,lead,request from threads where id=$1", c.id());
  c.check(thread, 404, "Conversation unavailable");
  return thread;
}
export const inbox = {
  async inbox(c) {
    trader(c);
    const { body, rows } = c, q = typeof body.q === "string" && body.q.length <= 100 && !body.q.includes("\0") ? body.q.trim().replace(/[\\%_]/g, "\\$&") : "";
    const found = await rows(
      `select * from (select t.id,t.lead,t.request,coalesce(l.title,r.title,'Request '||t.request) title,o.name,o.suspended,left(coalesce(z.body,d.note,''),160) preview,z.sender=$1 mine,coalesce(z.created,t.created) at,
        coalesce(z.id,0) last,${unread} unread from threads t ${topic} left join lateral (select id,body,sender,created from messages m where m.thread=t.id order by id desc limit 1) z on true
        where $3='' or concat_ws(' ',l.title,r.title,o.name,d.note) ilike '%'||$3||'%' or exists(select from messages m where m.thread=t.id and m.body ilike '%'||$3||'%')) x
       where not $4 or unread>0 order by at desc,id desc limit ${PAGE + 1} offset $5`, c.org, c.me.id, q, body.unread === true, pageOf(body.page) * PAGE);
    const { n } = await c.one(`select count(*)::int n from threads t where ${unread}>0`, c.org, c.me.id);
    return { threads: found.slice(0, PAGE), more: found.length > PAGE, unread: n };
  },
  async thread(c) {
    trader(c);
    const { rows, one } = c, { id, supplier, lead, request } = await find(c);
    const before = c.body.before === undefined ? 2147483647 : c.num("before");
    const about = await one(`select o.name,o.suspended,coalesce(l.title,r.title,'Request '||t.request) title,d.note,contact_email(t.lead) email,d.listing from threads t ${topic} where t.id=$2`, c.org, id);
    const found = await rows(`select id,sender=$1 mine,body,created from messages where thread=$2 and id<$3 order by id desc limit ${MESSAGES + 1}`, c.org, id, before);
    const messages = found.slice(0, MESSAGES).reverse();
    const files = messages.length ? await rows("select id,name,mime,size,message from files where message=any($1::int[]) order by created,id", messages.map((m) => m.id)) : [];
    return {
      id, lead, request, ...about, side: c.me.kind,
      messages: messages.map((m) => ({ ...m, files: files.filter((f) => f.message === m.id).map(({ id, name, mime, size }) => ({ id, name, mime, size })) })), more: found.length > MESSAGES,
      quotations: await rows("select q.id,q.request,q.total,q.status,q.revision,p.id \"order\",p.status order_status from quotes q join requests r on r.id=q.request left join orders p on p.quote=q.id where q.supplier=$1 and (r.id=$2 or r.lead=$3) order by q.id desc limit 10", supplier, request, lead),
    };
  },
  async thread_read(c) {
    trader(c);
    const { id } = await find(c);
    // Never past the newest message, and never backwards.
    await c.rows(`insert into thread_reads(thread,member,last) select $1,$2,coalesce(max(id),0) from messages where thread=$1 and id<=$3
      on conflict(thread,member) do update set last=greatest(thread_reads.last,excluded.last)`, id, c.me.id, c.num("last", 0));
    return { ok: true };
  },
  async thread_send(c) {
    trader(c);
    return send(c, (await find(c)).id);
  },
  // The first message about a request, a quotation or an order. A buyer names the supplier.
  async thread_start(c) {
    trader(c);
    const { id } = await c.one("select start_thread($1,$2) id", c.num("request"), c.me.kind === "buyer" ? c.num("supplier") : null);
    c.check(id, 404, "Request unavailable");
    return send(c, id);
  },
  async preferences(c) {
    trader(c);
    const muted = (await c.rows("select kind from muted_kinds")).map((m) => m.kind);
    return {
      kinds: noticeKinds.filter(([, , side]) => !side || side === c.me.kind).map(([kind, label, , locked]) => ({ kind, label, locked: Boolean(locked), on: !muted.includes(kind) })),
      channels: [{ name: "In the workspace", available: true }, { name: "Email", available: false }, { name: "WhatsApp", available: false }],
    };
  },
  async save_preferences(c) {
    trader(c);
    const { off } = c.body, own = noticeKinds.filter(([, , side]) => !side || side === c.me.kind);
    c.check(Array.isArray(off) && off.every((kind) => own.some(([name]) => name === kind)), 400, "Check the notice kinds");
    c.check(!off.some((kind) => own.find(([name]) => name === kind)[3]), 400, "Orders, payments and security notices always show");
    await c.rows("delete from muted_kinds where member=$1", c.me.id);
    await c.rows("insert into muted_kinds(member,kind) select $1,k from unnest($2::text[]) k on conflict do nothing", c.me.id, off);
    await c.event("preferences_saved", c.me.id);
    return { ok: true };
  },
};
