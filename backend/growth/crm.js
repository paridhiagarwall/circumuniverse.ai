// Supplier CRM commands. Row security limits every query to the caller's organization.
export const stages = ["new", "contacted", "qualified", "quoted", "negotiation", "won", "lost"];
const text = (v, max) => typeof v === "string" && v.length <= max && !v.includes("\0");
const mail = /^[^\s@]{1,64}@[^\s@]{1,110}\.[^\s@]{2,}$/;
export function readContact(row) {
  const name = row?.name?.trim?.(), email = row?.email?.trim?.().toLowerCase() || null, phone = row?.phone?.trim?.() || null;
  const tags = readTags(row?.tags);
  if (!text(name, 120) || !name || !text(row.company ?? "", 120) || (email && (!mail.test(email) || email.length > 180)) || (phone && !/^\+?[0-9 ()-]{6,30}$/.test(phone)) || !tags) return null;
  return { name, company: (row.company ?? "").trim(), email, phone, tags };
}
function readTags(value) {
  const tags = [...new Set((Array.isArray(value) ? value : String(value ?? "").split(",")).map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  return tags.length <= 10 && tags.every((t) => t.length <= 30) ? tags : null;
}
const seller = ({ me, allow }) => allow(me.kind === "supplier" && me.status === "verified" && ["owner", "sales"].includes(me.role));
const optional = (body, key) => (body[key] === undefined || body[key] === "" ? null : Number(body[key]));
// Trigger rules report 23514. Show them as a normal conflict.
async function guarded(work, check) {
  try {
    return await work();
  } catch (error) {
    if (error.code === "23514") check(false, 409, error.message.includes("violates") ? "Check the supplied fields" : error.message);
    throw error;
  }
}
export const crm = {
  async crm_board(c) {
    seller(c);
    const { rows, body } = c;
    const q = text(body.q, 100) ? body.q : "", owner = Number.isInteger(body.owner) ? body.owner : null;
    const deals = await rows(
      `select d.id,d.title,d.value,d.stage,d.priority,d.owner,d.tags,d.lost_reason,d.source,d.version,d.lead,d.quote,d.created,d.updated,c.id contact,c.name,c.company,c.email,c.phone,
       (select min(due) from tasks t where t.deal=d.id and t.done is null) due from deals d join contacts c on c.id=d.contact
       where concat_ws(' ',d.title,c.name,c.company,array_to_string(d.tags,' ')) ilike '%'||$1||'%' and ($2::int is null or d.owner=$2) and ($3='' or d.priority=$3)
       and (d.closed is null or d.closed>now()-interval '90 days') order by d.updated desc,d.id desc limit 300`,
      q, owner, ["low", "normal", "high"].includes(body.priority) ? body.priority : "");
    return { stages, deals, team: await rows("select * from team_members()") };
  },
  async crm_deal(c) {
    seller(c);
    const deal = await c.one("select d.*,c.name,c.company,c.email,c.phone from deals d join contacts c on c.id=d.contact where d.id=$1", c.id());
    c.check(deal, 404, "Deal unavailable");
    return {
      deal,
      activity: await c.rows("select a.id,a.kind,a.body,a.at,t.email actor from deal_activity a left join team_members() t on t.id=a.actor where a.deal=$1 order by a.id desc limit 50", deal.id),
      tasks: await c.rows("select id,title,due::text,owner,done from tasks where deal=$1 order by done nulls first,due nulls last,id limit 50", deal.id),
      messages: deal.lead ? await c.rows("select id,sender,body,created from messages where lead=$1 order by id desc limit 50", deal.lead) : [],
    };
  },
  async crm_save_deal(c) {
    seller(c);
    const { body, one, check, num, str, org } = c;
    const tags = readTags(body.tags), value = optional(body, "value"), owner = optional(body, "owner"), priority = body.priority || "normal";
    check(tags && ["low", "normal", "high"].includes(priority) && (value === null || (Number.isSafeInteger(value) && value >= 0 && value <= 2147483647)) && (owner === null || Number.isInteger(owner)));
    if (body.id === undefined) {
      const contact = await one("select id from contacts where id=$1", num("contact"));
      check(contact, 404, "Contact unavailable");
      const deal = await guarded(() => one("insert into deals(org,contact,title,value,priority,owner,tags,source) values($1,$2,$3,$4,$5,$6,$7,'manual') returning id", org, contact.id, str("title"), value, priority, owner, tags), check);
      await c.event("deal_created", deal.id);
      return deal;
    }
    c.conflict(await guarded(() => one("update deals set title=$2,value=$3,priority=$4,owner=$5,tags=$6,version=version+1 where id=$1 and version=$7 returning id", c.id(), str("title"), value, priority, owner, tags, num("version")), check));
    return { ok: true };
  },
  async crm_move(c) {
    seller(c);
    const stage = c.str("stage");
    c.check(stages.includes(stage), 400, "Check stage");
    const reason = stage === "lost" ? c.str("reason") : null;
    c.conflict(await guarded(() => c.one("update deals set stage=$2,lost_reason=$3,version=version+1 where id=$1 and version=$4 and stage<>$2 returning id", c.id(), stage, reason, c.num("version")), c.check));
    return c.event("deal_" + stage, c.id());
  },
  async crm_note(c) {
    seller(c);
    c.check(await c.one("select id from deals where id=$1", c.id()), 404, "Deal unavailable");
    await c.rows("insert into deal_activity(org,deal,actor,kind,body) values($1,$2,$3,'note',$4)", c.org, c.id(), c.me.id, c.str("body", 1000));
    return { ok: true };
  },
  async crm_contacts(c) {
    seller(c);
    const page = Math.min(1000, Math.max(0, Number.isInteger(c.body.page) ? c.body.page : 0));
    const found = await c.rows(
      `select c.*,(select count(*)::int from deals d where d.contact=c.id) deals from contacts c
       where concat_ws(' ',name,company,email,phone,array_to_string(tags,' ')) ilike '%'||$1||'%' order by lower(name),id limit 51 offset $2`,
      text(c.body.q, 100) ? c.body.q : "", page * 50);
    return { contacts: found.slice(0, 50), more: found.length > 50 };
  },
  async crm_save_contact(c) {
    seller(c);
    const contact = readContact(c.body);
    c.check(contact, 400, "Check the contact name, email and phone");
    const { name, company, email, phone, tags } = contact;
    const same = email && (await c.one("select id from contacts where lower(email)=$1 and id<>$2", email, c.body.id ?? 0));
    c.check(!same, 409, "A contact with this email already exists");
    if (c.body.id !== undefined) {
      c.check(await c.one("update contacts set name=$2,company=$3,email=$4,phone=$5,tags=$6,updated=now() where id=$1 returning id", c.id(), name, company, email, phone, tags), 404, "Contact unavailable");
      return { ok: true };
    }
    const saved = await c.one("insert into contacts(org,name,company,email,phone,tags,source) values($1,$2,$3,$4,$5,$6,'manual') returning id", c.org, name, company, email, phone, tags);
    // Same phone or company is a hint, not a rule. The person decides.
    const similar = await c.rows("select id,name,company from contacts where id<>$1 and ((phone is not null and phone=$2) or (company<>'' and lower(company)=lower($3))) limit 5", saved.id, phone, company);
    return { ...saved, similar };
  },
  async crm_import(c) {
    seller(c);
    const { body, check } = c;
    check(body.permission === true, 400, "Confirm that you may store these contacts");
    check(Array.isArray(body.contacts) && body.contacts.length > 0 && body.contacts.length <= 500, 400, "Import 1 to 500 contacts at a time");
    const report = { added: 0, duplicates: 0, invalid: [] };
    for (const [index, raw] of body.contacts.entries()) {
      const contact = readContact(raw);
      if (!contact) { report.invalid.push(index + 1); continue; }
      const { name, company, email, phone, tags } = contact;
      const added = await c.one("insert into contacts(org,name,company,email,phone,tags,source) values($1,$2,$3,$4,$5,$6,'import') on conflict do nothing returning id", c.org, name, company, email, phone, tags);
      report[added ? "added" : "duplicates"]++;
    }
    await c.event("contacts_imported", report.added);
    return report;
  },
  async crm_export(c) {
    seller(c);
    await c.event("contacts_exported");
    return { contacts: await c.rows("select name,company,email,phone,array_to_string(tags,',') tags,source from contacts order by id limit 5000") };
  },
  async crm_tasks(c) {
    seller(c);
    return {
      tasks: await c.rows("select t.id,t.title,t.due::text,t.owner,t.done,t.deal,d.title deal_title,(t.done is null and t.due<current_date) late from tasks t left join deals d on d.id=t.deal where t.done is null or t.done>now()-interval '14 days' order by t.done nulls first,t.due nulls last,t.id limit 200"),
      team: await c.rows("select * from team_members()"),
    };
  },
  async crm_save_task(c) {
    seller(c);
    const { body, check } = c;
    const due = body.due || null, deal = optional(body, "deal"), owner = optional(body, "owner") ?? c.me.id;
    check((due === null || (/^\d{4}-\d\d-\d\d$/.test(due) && !Number.isNaN(Date.parse(due)))) && Number.isInteger(owner), 400, "Check the due date and owner");
    if (deal !== null) check(Number.isInteger(deal) && (await c.one("select id from deals where id=$1", deal)), 404, "Deal unavailable");
    if (body.id !== undefined) {
      // The deal of a task stays. An owner who left can keep the task until someone chooses a new one.
      const task = await c.one("select owner from tasks where id=$1", c.id());
      check(task, 404, "Task unavailable");
      const sql = "update tasks set title=$2,due=$3" + (task.owner === owner ? "" : ",owner=$4") + " where id=$1 returning id";
      return guarded(() => c.one(sql, c.id(), c.str("title", 200), due, ...(task.owner === owner ? [] : [owner])), check);
    }
    return guarded(() => c.one("insert into tasks(org,deal,title,due,owner,author) values($1,$2,$3,$4,$5,$6) returning id", c.org, deal, c.str("title", 200), due, owner, c.me.id), check);
  },
  async crm_delete_task(c) {
    seller(c);
    c.check((await c.one("select crm_delete_task($1) done", c.id())).done, 404, "Task unavailable");
    return { ok: true };
  },
  async crm_delete_contact(c) {
    seller(c);
    const { result } = await c.one("select crm_erase_contact($1) result", c.id());
    c.check(result, 404, "Contact unavailable");
    await c.event("contact_erased", c.id());
    return { result };
  },
  async crm_done_task(c) {
    seller(c);
    c.check(typeof c.body.done === "boolean");
    c.check(await c.one("update tasks set done=case when $2 then now() end where id=$1 returning id", c.id(), c.body.done), 404, "Task unavailable");
    return { ok: true };
  },
};
