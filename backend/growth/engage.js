// Customer engagement commands. SQL functions in 028.sql check the permission again and hold the rules.
const plain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const intOr = (value, fallback) => (Number.isInteger(value) && value >= 0 && value <= 2147483647 ? value : fallback);
// Rule errors from SQL carry a plain message. Show them as a normal refusal.
async function guarded(c, work) {
  try {
    return await work();
  } catch (error) {
    if (error.code === "42501") c.allow(false);
    if (error.code === "22023") c.check(false, 400, error.message);
    if (error.code === "23514") c.check(false, 409, error.message.includes("violates") ? "Check the supplied fields" : error.message);
    throw error;
  }
}
const call = async (c, sql, ...args) => (await guarded(c, () => c.one(`select ${sql} result`, ...args))).result;
const catalog = (c) => c.one("select rule_fields() fields, trusted_events() events, client_events() client_events, workspace_pages() pages");
const journeyColumns = "id,name,status,revision,version,template,updated";
async function change(c, action, revision = null) {
  const result = await call(c, "change_journey($1,$2,$3)", c.id(), action, revision);
  c.conflict(result);
  await c.event("journey_" + action, c.id());
  return result;
}
function segmentInput(c) {
  const { kind, rule = null, orgs = null } = c.body;
  c.check(["dynamic", "static"].includes(kind), 400, "Choose a rule or a list");
  c.check(kind === "dynamic" ? plain(rule) : Array.isArray(orgs) && orgs.length <= 500 && orgs.every((n) => intOr(n, 0) > 0), 400, "Check the rule or the list");
  return kind === "dynamic" ? [JSON.stringify(rule), null] : [null, orgs];
}
export const engage = {
  async track_use(c) {
    const { page = null, id = null } = c.body;
    c.check((page === null || typeof page === "string") && (id === null || intOr(id, 0) > 0));
    await call(c, "track_use($1,$2,$3)", c.str("name", 40), page, id);
    return { ok: true };
  },
  async onboarding(c) {
    const { skip = null } = c.body;
    c.check(skip === null || typeof skip === "boolean");
    return call(c, "my_onboarding($1)", skip);
  },
  async guidance_preference(c) {
    const { on = null } = c.body;
    c.check(on === null || typeof on === "boolean");
    const guidance = await call(c, "my_guidance($1)", on);
    if (on !== null) await c.event("guidance_turned_" + (on ? "on" : "off"));
    return { on: guidance };
  },

  async customers_list(c) {
    c.allow(c.can("customers.read"));
    const { q = "", lifecycle = "", health = "" } = c.body;
    c.check([q, lifecycle, health].every((v) => typeof v === "string" && v.length <= 100 && !v.includes("\0")));
    const found = await guarded(c, () => c.rows("select * from customers_page($1,$2,$3,$4)", q.trim(), lifecycle, health, Math.min(1000, intOr(c.body.page, 0))));
    return { customers: found.slice(0, 25), more: found.length > 25 };
  },
  async customer_detail(c) {
    c.allow(c.can("customers.read"));
    const found = await call(c, "customer_view($1)", c.id());
    c.check(found, 404, "Customer unavailable");
    return found;
  },
  async follow_ups(c) {
    c.allow(c.can("customers.read"));
    return { follow_ups: await c.rows("select * from open_follow_ups()") };
  },
  async follow_up_done(c) {
    c.allow(c.can("customers.read"));
    c.conflict(await call(c, "close_follow_up($1)", c.id()));
    await c.event("follow_up_done", c.id());
    return { ok: true };
  },

  async segments_list(c) {
    c.allow(c.can("engage.read"));
    return {
      ...(await catalog(c)),
      segments: await c.rows(`select s.id,s.name,s.kind,s.rule,s.orgs,s.version,s.updated,v.total from segments s
        join segment_versions v on v.segment=s.id and v.version=s.version order by lower(s.name) limit 200`),
    };
  },
  async segment_preview(c) {
    c.allow(c.can("engage.read"));
    return call(c, "segment_preview($1,$2)", ...segmentInput(c));
  },
  async segment_save(c) {
    c.allow(c.can("engage.write"));
    const [rule, orgs] = segmentInput(c), id = c.body.id === undefined ? null : c.id();
    const saved = await call(c, "save_segment($1,$2,$3,$4,$5,$6)", id, c.str("name", 80), c.body.kind, rule, orgs, id === null ? null : c.num("version"));
    c.conflict(saved);
    await c.event("segment_saved", saved.id);
    return saved;
  },
  async segment_history(c) {
    c.allow(c.can("engage.read"));
    return { versions: await c.rows("select version,name,rule,orgs,total,author,at from segment_versions where segment=$1 order by version desc limit 50", c.id()) };
  },

  async journeys_list(c) {
    c.allow(c.can("engage.read"));
    return {
      ...(await catalog(c)),
      channels: await c.rows("select name,enabled from engage_channels order by enabled desc,name"),
      segments: await c.rows("select id,name from segments order by lower(name) limit 200"),
      journeys: await c.rows(`select ${journeyColumns},(version is not null and graph is distinct from (select v.graph from journey_versions v where v.journey=j.id and v.version=j.version)) changed,
        (select count(*)::int from journey_runs r where r.journey=j.id and state='active') active,(select count(*)::int from journey_runs r where r.journey=j.id and state='failed') failed,
        (select count(*)::int from journey_runs r where r.journey=j.id) total from journeys j order by status='archived',id limit 200`),
    };
  },
  async journey_open(c) {
    c.allow(c.can("engage.read"));
    const journey = await c.one(`select ${journeyColumns},graph from journeys where id=$1`, c.id());
    c.check(journey, 404, "Journey unavailable");
    return { journey, problems: await call(c, "graph_check($1)", JSON.stringify(journey.graph)) };
  },
  // A draft may be unfinished, so problems are reported and block only publication.
  async journey_save(c) {
    c.allow(c.can("engage.write"));
    const { graph } = c.body, name = c.str("name", 80);
    c.check(plain(graph) && JSON.stringify(graph).length <= 90000, 400, "Check the steps");
    const text = JSON.stringify(graph);
    const saved = await guarded(c, () => c.body.id === undefined
      ? c.one("insert into journeys(name,graph,author) values($1,$2,$3) returning id,revision", name, text, c.me.id)
      : c.one("update journeys set name=$2,graph=$3,revision=revision+1,updated=now() where id=$1 and revision=$4 returning id,revision", c.id(), name, text, c.num("revision")));
    c.conflict(saved);
    await c.event("journey_saved", saved.id);
    return { ...saved, problems: await call(c, "graph_check($1)", text) };
  },
  async journey_validate(c) {
    c.allow(c.can("engage.read"));
    if (c.body.graph === undefined) return { problems: (await engage.journey_open(c)).problems };
    return { problems: await call(c, "graph_check($1)", JSON.stringify(c.body.graph)) };
  },
  async journey_test(c) {
    c.allow(c.can("engage.write"));
    const result = await call(c, "test_journey($1,$2)", c.id(), c.num("org"));
    c.check(result, 404, "Journey or organization unavailable");
    return result;
  },
  async journey_publish(c) {
    c.allow(c.can("engage.publish"));
    return change(c, "publish", c.num("revision"));
  },
  journey_pause: (c) => change(c, "pause"),
  journey_resume: (c) => change(c, "resume"),
  journey_archive: (c) => change(c, "archive"),
  async journey_clone(c) {
    c.allow(c.can("engage.write"));
    const copy = await c.one("insert into journeys(name,graph,author) select left(name,73)||' (copy)',graph,$2 from journeys where id=$1 returning id,revision", c.id(), c.me.id);
    c.check(copy, 404, "Journey unavailable");
    await c.event("journey_cloned", copy.id);
    return copy;
  },
  async journey_versions(c) {
    c.allow(c.can("engage.read"));
    return { versions: await c.rows("select version,graph,publisher,at from journey_versions where journey=$1 order by version desc limit 20", c.id()) };
  },
  async journey_runs(c) {
    c.allow(c.can("engage.read"));
    const { state = "" } = c.body;
    c.check(["", "active", "done", "exited", "failed"].includes(state));
    const runs = await c.rows(
      `select id,org,version,cause,state,node,due,steps,attempts,reason,started,finished,
       (select coalesce(jsonb_agg(jsonb_build_object('node',s.node,'type',s.type,'outcome',s.outcome,'at',s.at) order by s.id),'[]') from (select * from journey_steps x where x.run=r.id order by x.id desc limit 20) s) path
       from journey_runs r where journey=$1 and ($2='' or state=$2) order by id desc limit 50`, c.id(), state);
    const names = new Map((await c.rows("select * from run_names($1)", runs.map((r) => r.org))).map((o) => [o.id, o.name]));
    return { runs: runs.map((r) => ({ ...r, name: names.get(r.org) })) };
  },

  async analytics(c) {
    c.allow(c.can("analytics.read"));
    return call(c, "engagement_metrics($1)", c.body.days === undefined ? 30 : c.num("days", 7, 90));
  },
};
