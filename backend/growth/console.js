// Administration, support desk and feature flag commands. SQL in 027.sql enforces the same rules again.
import { createHash, randomBytes } from "node:crypto";
import { accountAccess, accountCommands } from "./account.js";
import { mailAllowed, mailLimit } from "./limits.js";
import { enqueue } from "./outbox.js";
// The permission of every command. "customer" is a member of a supplier or buyer organization, "owner" is its owner or buyer,
// "member" is any signed-in user, "staff" is any member of the platform organization.
export const access = {
  overview: "overview.read",
  system_health: "jobs.read",
  accounts_search: "accounts.read",
  account_detail: "accounts.read",
  approvals_list: "staff",
  approval_request: "staff",
  approval_decide: "approvals.decide",
  staff_list: "staff.manage",
  staff_invite: "staff.manage",
  staff_uninvite: "staff.manage",
  staff_change_role: "staff.manage",
  staff_disable: "staff.manage",
  support_queue: "support.read",
  ticket_view: "support.read",
  ticket_assign: "support.write",
  ticket_priority: "support.write",
  ticket_note: "support.write",
  ticket_answer: "support.write",
  ticket_close: "support.write",
  ticket_open: "customer",
  ticket_reply: "customer",
  tickets_mine: "customer",
  flags_list: "flags.write",
  flag_save: "flags.write",
  flags_mine: "member",
  ...accountAccess,
};
// The permission for each approval kind. approval_needs() in 034.sql holds the same list.
export const approvalKinds = {
  suspend_business: "accounts.suspend",
  restore_business: "accounts.suspend",
  change_role: "staff.manage",
  invite_staff: "staff.manage",
  refund_decision: "billing.decide",
  reset_mfa: "support.write",
  close_business: "accounts.suspend",
  erase_members: "accounts.suspend",
};
const statuses = ["open", "answered", "closed"];
const optionalText = ({ body, check }, key, max = 100) => {
  const value = body[key] ?? "";
  check(typeof value === "string" && value.length <= max && !value.includes("\0"), 400, "Check " + key);
  return value.trim();
};
const pageOf = ({ body }) => Math.min(1000, Math.max(0, Number.isInteger(body.page) ? body.page : 0));
// SQL rules report a refusal (42501), a conflict (23514) or a bad value (22023). Show them as such.
async function guarded(c, work) {
  try {
    return await work();
  } catch (error) {
    const technical = /violates|permission denied/.test(error.message);
    if (error.code === "42501") c.check(false, 403, technical ? "Access denied" : error.message);
    if (error.code === "23514") c.check(false, 409, technical ? "Check the supplied fields" : error.message);
    if (error.code === "22023") c.check(false, 400, error.message);
    throw error;
  }
}
const ask = (c, kind, target, detail) =>
  c.one("select approval_request($1,$2,$3,$4) id", kind, target, detail, c.str("reason"));
async function ticketFor(c, open = true) {
  const ticket = await c.one("select id,org,status from tickets where id=$1", c.id());
  c.check(ticket, 404, "Ticket unavailable");
  if (open) c.check(ticket.status !== "closed", 409, "This ticket is closed");
  return ticket;
}
const post = (c, ticket, staff, internal) =>
  c.rows("insert into ticket_messages(ticket,org,author,staff,internal,body) values($1,$2,$3,$4,$5,$6)", ticket.id, ticket.org, c.me.id, staff, internal, c.str("body", 2000));
const commands = {
  overview: async (c) => (await c.one("select overview() data")).data,
  system_health: async (c) => (await c.one("select system_health() data")).data,
  async accounts_search(c) {
    const { body, check } = c, status = body.status ?? "", kind = body.kind ?? "";
    check(["", "pending", "verified", "rejected", "suspended", "closed"].includes(status) && ["", "supplier", "buyer"].includes(kind));
    const found = await c.rows("select * from accounts_search($1,$2,$3,$4,$5)", optionalText(c, "q"), optionalText(c, "city", 60), status, kind, pageOf(c));
    return { accounts: found.slice(0, 25), more: found.length > 25 };
  },
  async account_detail(c) {
    const { data } = await c.one("select account_detail($1) data", c.id());
    c.check(data, 404, "Account unavailable");
    return data;
  },
  async approvals_list(c) {
    return {
      approvals: await c.rows("select * from approvals_list()"),
      refunds: await c.rows("select * from open_refunds()"),
      kinds: Object.keys(approvalKinds).filter((kind) => c.can(approvalKinds[kind])),
    };
  },
  async approval_request(c) {
    const kind = c.str("kind"), { body, check } = c;
    check(Object.hasOwn(approvalKinds, kind), 400, "Check kind");
    c.allow(c.can(approvalKinds[kind]));
    const detail = body.detail ?? {};
    check(typeof detail === "object" && !Array.isArray(detail) && Object.values(detail).every((v) => typeof v === "string" && v.length <= 180 && !v.includes("\0")), 400, "Check detail");
    return ask(c, kind, body.target == null ? null : c.num("target"), detail);
  },
  async approval_decide(c) {
    c.check(typeof c.body.approve === "boolean", 400, "Check approve");
    const note = optionalText(c, "note", 300);
    c.check(c.body.approve || note, 400, "Give a reason for the rejection");
    return c.one("select approval_decide($1,$2,$3) state", c.id(), c.body.approve, note);
  },
  staff_list: async (c) => (await c.one("select staff_list() data")).data,
  async staff_invite(c) {
    const email = c.str("email", 180).toLowerCase(), token = randomBytes(32).toString("hex");
    c.check(/^\S+@\S+\.\S+$/.test(email), 400, "Check email");
    const invitation = await c.one("select staff_invite($1,$2,$3) id", email, c.str("role", 40), createHash("sha256").update(token).digest("hex"));
    c.check(await mailAllowed(c.rows, email, "invite", c.org), 429, mailLimit);
    await enqueue(c.rows, { email, purpose: "invite", token }, { member: c.me.id });
    return invitation;
  },
  async staff_uninvite(c) {
    c.conflict((await c.one("select staff_uninvite($1) done", c.id())).done);
    return { ok: true };
  },
  // A role change starts only after a second person approves it.
  staff_change_role: (c) => ask(c, "change_role", c.id(), { role: c.str("role", 40) }),
  async staff_disable(c) {
    await c.one("select staff_disable($1)", c.id());
    return { ok: true };
  },
  async support_queue(c) {
    const status = c.body.status ?? "";
    c.check(["", ...statuses].includes(status), 400, "Check status");
    return {
      tickets: await c.rows(
        `select t.id,t.subject,t.status,t.priority,t.assignee,t.created,t.updated,o.name organization from tickets t join organizations o on o.id=t.org
         where (case when $1='' then t.status<>'closed' else t.status=$1 end) and (not $2 or t.assignee=$3)
         order by array_position(array['urgent','high','normal','low'],t.priority),t.updated,t.id limit 100`,
        status, c.body.mine === true, c.me.id),
      team: await c.rows("select * from support_team()"),
    };
  },
  async ticket_view(c) {
    const { id } = await ticketFor(c, false);
    return {
      ticket: await c.one("select t.id,t.org,t.subject,t.status,t.priority,t.assignee,t.created,t.updated,o.name organization,p.email from tickets t join organizations o on o.id=t.org left join ticket_people(t.id) p on p.id=t.author where t.id=$1", id),
      messages: await c.rows("select m.id,m.staff,m.internal,m.body,m.at,p.email author from ticket_messages m left join ticket_people($1) p on p.id=m.author where m.ticket=$1 order by m.id limit 300", id),
      team: await c.rows("select * from support_team()"),
    };
  },
  async ticket_assign(c) {
    const { id } = await ticketFor(c);
    await c.rows("update tickets set assignee=$2 where id=$1", id, c.body.member === null ? null : c.num("member"));
    return c.event("ticket_assigned", id);
  },
  async ticket_priority(c) {
    const { id } = await ticketFor(c), priority = c.str("priority");
    c.check(["low", "normal", "high", "urgent"].includes(priority), 400, "Check priority");
    await c.rows("update tickets set priority=$2 where id=$1", id, priority);
    return c.event("ticket_priority_changed", id);
  },
  async ticket_note(c) {
    const ticket = await ticketFor(c, false);
    await post(c, ticket, true, true);
    return c.event("ticket_note_added", ticket.id);
  },
  async ticket_answer(c) {
    const ticket = await ticketFor(c);
    await post(c, ticket, true, false);
    return c.event("ticket_answered", ticket.id);
  },
  async ticket_close(c) {
    const { id } = await ticketFor(c);
    await c.rows("update tickets set status='closed',updated=now() where id=$1", id);
    return c.event("ticket_closed", id);
  },
  async ticket_open(c) {
    const ticket = await c.one("insert into tickets(org,author,subject) values($1,$2,$3) returning id,org", c.org, c.me.id, c.str("subject", 160));
    await post(c, ticket, false, false);
    await c.event("ticket_opened", ticket.id);
    return { id: ticket.id };
  },
  async ticket_reply(c) {
    const ticket = await ticketFor(c, false);
    await post(c, ticket, false, false);
    await c.event("ticket_replied", ticket.id);
    return { ok: true };
  },
  async tickets_mine(c) {
    const page = pageOf(c);
    const found = await c.rows("select id,subject,status,created,updated from tickets order by updated desc,id desc limit 26 offset $1", page * 25);
    const tickets = found.slice(0, 25);
    // Row security leaves internal notes out. Staff members have no name here.
    const messages = await c.rows(
      `select * from (select id,ticket,staff,body,at,(author=$2) mine,row_number() over(partition by ticket order by id desc) n from ticket_messages where ticket=any($1)) m where n<=100 order by id`,
      tickets.map((t) => t.id), c.me.id);
    return { tickets: tickets.map((t) => ({ ...t, messages: messages.filter((m) => m.ticket === t.id).map(({ n: _n, ticket: _t, ...m }) => m) })), more: found.length > 25 };
  },
  async flags_list(c) {
    return {
      flags: await c.rows("select id,key,description,enabled,environments,organizations,roles,percentage,emergency_off,version,updated from feature_flags order by key limit 500"),
      roles: [...new Set([...(await c.rows("select distinct role from role_permissions order by role")).map((r) => r.role), "owner", "sales", "buyer"])],
    };
  },
  async flag_save(c) {
    const { body, check } = c, { enabled, environments = [], organizations = [], roles = [], emergency_off = false } = body;
    const list = (value, max, ok) => Array.isArray(value) && value.length <= max && value.every(ok);
    check(typeof enabled === "boolean" && typeof emergency_off === "boolean", 400, "Check enabled");
    check(list(environments, 3, (e) => ["local", "preview", "production"].includes(e)), 400, "Check environments");
    check(list(organizations, 200, (o) => Number.isInteger(o) && o > 0 && o <= 2147483647), 400, "Check organizations");
    check(list(roles, 20, (r) => typeof r === "string" && /^[a-z]{1,40}$/.test(r)), 400, "Check roles");
    const values = [c.str("description"), enabled, environments, organizations, roles, c.num("percentage", 0, 100), emergency_off];
    if (body.id === undefined) {
      const key = c.str("key", 60);
      check(/^[a-z][a-z0-9_]{1,59}$/.test(key), 400, "Use lowercase letters, digits and _ in the key");
      return c.one("insert into feature_flags(key,description,enabled,environments,organizations,roles,percentage,emergency_off) values($1,$2,$3,$4,$5,$6,$7,$8) returning id,version", key, ...values);
    }
    const saved = await c.one("update feature_flags set description=$3,enabled=$4,environments=$5,organizations=$6,roles=$7,percentage=$8,emergency_off=$9 where id=$1 and version=$2 returning id,version", c.id(), c.num("version"), ...values);
    c.conflict(saved);
    return saved;
  },
  flags_mine: async (c) => ({ flags: (await c.one("select flags_mine() keys")).keys }),
  ...accountCommands,
};
const permitted = {
  member: () => true,
  staff: ({ me }) => me.kind === "platform",
  owner: ({ me }) => me.kind !== "platform" && ["owner", "buyer"].includes(me.role),
  customer: ({ me }) => me.kind !== "platform" && ["owner", "sales", "buyer"].includes(me.role),
};
export const console_ = Object.fromEntries(
  Object.entries(commands).map(([name, run]) => [
    name,
    (c) => {
      const need = access[name];
      c.allow(permitted[need] ? permitted[need](c) : c.can(need));
      return guarded(c, () => run(c));
    },
  ]),
);
