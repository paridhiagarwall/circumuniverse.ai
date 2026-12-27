import { marketplaceRowLock } from "./locks.js";
import { authPool, assertAuthRole } from "./auth-db.js";
import { verifyFactor, manageFactor } from "./mfa.js";
import { createTransport } from "./transport.js";
import { hostedTransport } from "./hosted.js";
import { SharedLimit } from "./limits.js";
import { authorized, jobPools, runJobs } from "./jobs.js";
import { missingSettings, stage } from "./runtime.js";
import { team, issueConfirmation } from "./team.js";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { pool, plans, effective } from "./db.js";
import { readState } from "./state.js";
import { recovery } from "./identity.js";
import { billing, reconcileBilling } from "./billing.js";
import { lifecycleReview } from "./provider-lifecycle.js";
import { decodeImage } from "./images.js";
import { crm } from "./crm.js";
import { catalog as catalogCommands } from "./catalog.js";
import { console_ } from "./console.js";
import { engage } from "./engage.js";
import { subscriptions } from "./subscriptions.js";
import { planCatalog } from "./plans.js";
import { procurement } from "./procurement.js";
import { inbox } from "./inbox.js";
import { advertising } from "./advertising.js";
import { files } from "./files.js";
import { checkoutConfig, prepareCheckout } from "./provider-api.js";
import { paymentsPool, assertPaymentsRole } from "./payments-db.js";
import { verifyWebhook } from "./razorpay-webhook.js";
import { enqueueEvent } from "./provider-integration.js";
const missing = missingSettings();
if (missing.length) throw Error("Check settings: " + missing.join(", "));
const hosted = stage() === "preview";
// Local counters stay in memory. Hosted counters must survive across function instances.
const limit = (name, options) =>
  rateLimit({ windowMs: 60000, message: { error: "Slow down" }, ...options, ...(hosted ? { store: new SharedLimit(pool, name) } : {}) });
const checkout = checkoutConfig();
// Feature modules. Each command checks its own permission before it reads or writes.
const features = { ...crm, ...catalogCommands, ...console_, ...engage, ...subscriptions, ...procurement, ...inbox, ...advertising, ...files };
const app = express();
const {
  rows: [guard],
} = await pool.query(
  "select current_user,rolsuper,rolbypassrls from pg_roles where rolname=current_user",
);
if (
  guard.current_user !== "growth_runtime" ||
  guard.rolsuper ||
  guard.rolbypassrls
)
  throw Error("Restricted growth_runtime required");
if (!/^[a-f0-9]{64}$/i.test(process.env.GROWTH_MFA_SECRET ?? ""))
  throw Error("Configure GROWTH_MFA_SECRET");
await assertAuthRole();
const { rows: [billingSettings] } = await pool.query("select mode from billing_settings where singleton");
if (billingSettings?.mode !== checkout.mode) throw Error("Payment mode differs from the provisioned database");
const { rows: catalog } = await pool.query("select code,monthly,annual,listings,seats,offered from plan_catalog");
if (catalog.length !== Object.keys(planCatalog).length || catalog.some(({ code, ...p }) => Object.entries(p).some(([key, value]) => planCatalog[code]?.[key] !== value)))
  throw Error("plans.js differs from the plan_catalog table");
if (checkout.available) await assertPaymentsRole();
const transport = hosted ? hostedTransport(app) : createTransport(app);
app.use((req, res, next) => {
  const started = performance.now();
  res.on("finish", () =>
    console.log(
      JSON.stringify({
        method: req.method,
        status: res.statusCode,
        ms: Math.round(performance.now() - started),
      }),
    ),
  );
  next();
});

app.use(
  // Safari upgrades loopback requests too, so plain local HTTP would load no scripts or styles.
  helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: hosted || process.env.GROWTH_TLS_CERT ? [] : null } } }),
  express.static(new URL("../../growth/dist/", import.meta.url).pathname),
);
app.post("/webhooks/razorpay",
  limit("webhook", { limit: 120 }),
  express.raw({ type: "application/json", limit: "200kb" }),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!checkout.available) return res.status(503).json({ error: "Provider webhook disabled" });
    let event;
    try { event = verifyWebhook(req.body, req.headers, checkout.verifyEnv); }
    catch { return res.status(400).json({ error: "Invalid provider webhook" }); }
    try { return res.json(await enqueueEvent(paymentsPool, event)); }
    catch (error) {
      if ([400,404,409].includes(error.status)) return res.status(error.status).json({ error: "Provider event rejected" });
      throw error;
    }
  });
app.get("/health", async (req, res) => {
  await pool.query("select 1 from organizations limit 1");
  await authPool.query("select 1 from members limit 0");
  if (checkout.available) await paymentsPool.query("select 1 from billing_settings limit 1");
  res.json({ ok: true });
});
// A scheduler calls this with a private bearer secret. Without the secret the route does not exist.
app.post("/jobs/run", limit("jobs", { limit: 30 }), async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!authorized(req.headers.authorization, process.env.GROWTH_CRON_SECRET)) return res.status(404).json({ error: "Not found" });
  res.json(await runJobs(jobPools()));
});
app.get("/images/:id",
  limit("image", { limit: 600 }),
  async (req, res) => {
    const id = /^[0-9]{1,9}$/.test(req.params.id) ? Number(req.params.id) : 0;
    const { rows: [image] } = await pool.query("select * from listing_image($1)", [id]);
    res.set("Cache-Control", "no-cache");
    if (!image) return res.status(404).json({ error: "No image" });
    res.type(image.mime).send(image.data);
  });
app.use("/v1/listing_image", express.json({ limit: "420kb" }));
app.use(["/v1/crm_import", "/v1/catalog_import"], express.json({ limit: "200kb" }));
app.use(
  "/v1",
  limit("api", { limit: 500 }),
  express.json({ limit: "12kb" }),
);
app.use(
  [
    "/v1/register",
    "/v1/login",
    "/v1/recover",
    "/v1/reset",
    "/v1/join",
    "/v1/resend",
    "/v1/confirm",
    "/v1/mfa_start",
    "/v1/mfa_enable",
    "/v1/mfa_disable",
  ],
  limit("auth", { limit: 40, message: { error: "Try again in one minute" } }),
);
function check(ok, status = 400, message = "Check the supplied fields") {
  if (!ok) throw Object.assign(new Error(message), { status, safe: true });
}
const hash = (value) => createHash("sha256").update(value).digest("hex");
app.post("/v1/track", async (req, res) => {
  const { name, page } = req.body ?? {};
  try {
    await pool.query("select count_site_event($1,$2)", [String(name), String(page)]);
  } catch (error) {
    if (error.code !== "22023") throw error;
    return res.status(400).json({ error: "Unknown event" });
  }
  res.status(204).end();
});
app.all("/v1/:action", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { action } = req.params;
  const authentication = [
    "register",
    "login",
    "recover",
    "reset",
    "join",
    "mfa_start",
    "mfa_enable",
    "mfa_disable",
    "mfa_status",
  ].includes(action);
  const client = await (authentication ? authPool : pool).connect();
  const rows = async (sql, ...args) => (await client.query(sql, args)).rows;
  const one = async (...args) => (await rows(...args))[0];
  let me, token;
  const digest = hash(
    req.headers.cookie?.match(/(?:^|; *)cu=([a-f0-9]{64})(?:;|$)/)?.[1] || "",
  );
  const context = (user) =>
    rows(
      "select set_config('growth.org',$1,true),set_config('growth.role',$2,true),set_config('growth.actor',$3,true)",
      String(user?.org ?? ""),
      user?.role ?? "",
      String(user?.id ?? ""),
    );
  const event = (name, target = null) =>
    one(
      "insert into events(actor,org,action,target) values($1,$2,$3,$4)",
      me?.id,
      me?.org,
      name,
      target,
    );
  try {
    const read = action === "state";
    check(
      read
        ? req.method === "GET"
        : req.method === "POST" &&
            req.is("application/json") &&
            req.get("X-Workspace") === "growth",
      400,
    );
    await rows(
      read ? "begin isolation level repeatable read read only" : "begin",
    );
    const body = req.body ?? {};
    check(typeof body === "object" && !Array.isArray(body));
    await rows("select set_config('growth.digest',$1,true)", digest);
    const session = await one(
      "select id,org,role from members where id=session_user_id() and not disabled",
    );
    await context(session);
    if (session)
      me = await one(
        `select m.id,m.email,m.role,o.id org,o.name,o.city,o.kind,o.status,o.bio,o.store_version,${effective} plan,o.revision,o.ends,o.grace_until,o.cycle,o.trial,o.next_plan,o.next_cycle,staff_permissions() permissions from members m join organizations o on m.org=o.id where m.id=$1 and m.id=session_user_id() ${read ? "" : authentication ? "for update of m" : marketplaceRowLock}`,
        session.id,
      );
    function str(key, max = 300) {
      let v = body[key];
      check(
        typeof v === "string" &&
          v.trim().length &&
          v.length <= max &&
          !v.includes("\0"),
        400,
        "Check " + key,
      );
      return v.trim();
    }
    function num(key, min = 1, max = 2147483647) {
      let v = body[key];
      check(Number.isInteger(v) && v >= min && v <= max, 400, "Check " + key);
      return v;
    }
    const id = () => num("id");
    const allow = (ok) => check(ok, 403, "Access denied");
    const conflict = (ok) =>
      check(ok, 409, "Unavailable or already updated. Refresh and retry.");
    const verified = me?.status === "verified";
    const owner = me?.role === "owner";
    const seller =
      verified && me.kind === "supplier" && (owner || me.role === "sales");
    const buyer = verified && me.kind === "buyer";
    const org = me?.org;
    async function execute() {
      if (read) return readState(rows, me, req.query);
      if (action.startsWith("mfa_")) {
        check(me, 401, "Sign in first");
        return manageFactor({ action, body, me, one, rows, check, str });
      }
      check(body.currency === undefined || body.currency === "INR");
      if (
        action === "join" ||
        ["confirm", "resend", "invite", "revoke"].includes(action)
      ) {
        check(me || action === "join", 401, "Sign in first");
        return team({
          action,
          body,
          me,
          one,
          rows,
          event,
          context,
          check,
          allow,
          conflict,
          str,
          id,
        });
      }
      if (action === "recover" || action === "reset") {
        if (action === "recover")
          await rows(
            "select set_config('growth.email',$1,true)",
            str("email", 180).toLowerCase(),
          );
        else {
          await rows(
            "select set_config('growth.reset',$1,true)",
            hash(str("token", 64)),
          );
          const target = await one(
            "select member id from password_resets where digest=$1 and expires>now()",
            hash(str("token", 64)),
          );
          await context(target);
        }
        return recovery({ action, body, one, rows, check, str });
      }
      if (action === "login" || action === "register") {
        const email = str("email", 180).toLowerCase(),
          pass = body.password;
        check(
          /^\S+@\S+\.\S+$/.test(email) &&
            typeof pass === "string" &&
            pass.length >= 12 &&
            Buffer.byteLength(pass) <= 72,
          400,
          "Enter a valid email and a password of 12–72 bytes",
        );
        await rows("select set_config('growth.email',$1,true)", email);
        if (action === "register") {
          const kind = str("kind");
          check(["supplier", "buyer"].includes(kind));
          me = await one(
            "select * from register_org($1,$2,$3,$4,$5)",
            str("name", 80),
            str("city", 60),
            kind,
            email,
            await bcrypt.hash(pass, 11),
          );
        } else {
          me = await one(
            "select id,org,hash,email,role from members where email=$1 and not disabled for update",
            email,
          );
          check(
            (await bcrypt.compare(pass, me?.hash || dummy)) && me,
            401,
            "Invalid credentials",
          );
        }
        await context(me);
        if (action === "login") await verifyFactor(me, body, check, one);
        token = randomBytes(32).toString("hex");
        await rows(
          "delete from sessions where digest=$1 or expires<=now()",
          digest,
        );
        await rows(
          "insert into sessions(digest,member) values($1,$2)",
          hash(token),
          me.id,
        );
        if (action === "register") {
          await rows("select set_config('growth.digest',$1,true)", hash(token));
          await rows(
            "insert into reviews(org,evidence) values($1,$2)",
            me.org,
            str("evidence", 160),
          );
          await issueConfirmation(check, rows, me, email);
          await event("organization_created", me.org);
          await event("business_verification_submitted", me.org);
          await event("user_registered", me.id);
        }
        return;
      }
      check(me, 401, "Sign in first");
      if (Object.hasOwn(features, action))
        return features[action]({ me, org, can: (permission) => me.permissions.includes(permission), body, one, rows, event, check, allow, conflict, str, num, id, checkout });
      switch (action) {
        case "logout":
          await rows("select end_session()");
          return;
        case "resubmit":
          allow(
            ["owner", "buyer"].includes(me.role) && me.status === "rejected",
          );
          conflict(
            await one(
              "update reviews set reason=null,evidence=$1,submitted=now(),version=version+1,reviewer=null,decided=null where org=$2 returning org",
              str("evidence", 160),
              org,
            ),
          );
          await rows(
            "update organizations set status='pending' where id=$1",
            org,
          );
          return event("business_verification_submitted", org);
        case "reject":
        case "verify": {
          allow(me.role === "admin");
          const status = action === "verify" ? "verified" : "rejected";
          conflict(
            await one(
              "update organizations set status=$1 where id=$2 and status='pending' returning id",
              status,
              id(),
            ),
          );
          conflict(
            await one(
              "update reviews set reason=$1,reviewer=$2,decided=now() where org=$3 and version=$4 and decided is null and ($1::text is not null or confirmed is not null) returning org",
              action === "reject" ? str("reason") : null,
              me.id,
              id(),
              num("version"),
            ),
          );
          return event("business_" + status, id());
        }
        case "moderate":
          allow(me.role === "admin");
          conflict(
            await one(
              "update listings set visible=false where id=$1 and visible returning id",
              id(),
            ),
          );
          return event("listing_hidden", id());
        case "store":
          allow(owner && verified);
          conflict(
            await one(
              "update organizations set bio=$1,store_version=store_version+1 where id=$2 and store_version=$3 returning id",
              str("bio"),
              org,
              num("version", 0),
            ),
          );
          return event("storefront_published", org);
        case "list": {
          allow(seller && me.bio);
          const category = str("category");
          check(["Physical", "Digital", "SaaS", "Service"].includes(category));
          check(
            (
              await one(
                "select count(*)::int n from listings where org=$1 and visible",
                org,
              )
            ).n < (await one("select listings from my_limits()")).listings,
            409,
            "Listing limit reached. Upgrade in Membership.",
          );
          const item = await one(
            "insert into listings(org,title,category,details,price,minimum) values($1,$2,$3,$4,$5,$6) returning id",
            org,
            str("title", 90),
            category,
            str("details"),
            num("price"),
            num("minimum"),
          );
          await event("product_created", item.id);
          await event("product_published", item.id);
          return item;
        }
        case "read_notifications":
          allow(seller || buyer);
          await rows(
            "update notifications set read=now() where org=$1 and id<=$2 and read is null",
            org,
            id(),
          );
          return { ok: true };
        case "listing_image": {
          allow(seller);
          const bytes = decodeImage(body.mime, body.data);
          check(bytes, 400, "Use a PNG, JPEG or WebP image up to 300 KB");
          conflict(
            await one(
              `insert into listing_images(listing,org,mime,data) select id,org,$3,$4 from listings where id=$1 and org=$2 and removed is null
 on conflict(listing) do update set mime=excluded.mime,data=excluded.data,updated=now() returning listing`,
              id(),
              org,
              body.mime,
              bytes,
            ),
          );
          return event("product_image_saved", id());
        }
        case "message": {
          allow(seller || buyer);
          conflict(await one("select 1 where lead_counterparty($1) is not null", id()));
          await rows("insert into messages(lead,sender,body) values($1,$2,$3)", id(), org, str("body", 1000));
          return event("message_sent", id());
        }
        case "rate": {
          allow(buyer);
          const comment = body.comment ?? "";
          check(typeof comment === "string" && comment.length <= 500 && !comment.includes("\0"), 400, "Check comment");
          conflict(
            await one(
              `insert into supplier_ratings(order_id,buyer,supplier,stars,comment)
 select p.id,r.buyer,q.supplier,$3,$4 from orders p join requests r on r.id=p.request join quotes q on q.id=p.quote
 where p.id=$1 and r.buyer=$2 returning order_id`,
              id(),
              org,
              num("stars", 1, 5),
              comment.trim(),
            ),
          );
          return event("supplier_rated", id());
        }
        case "save_supplier":
          allow(buyer);
          conflict(await one("select id from directory where id=$1", id()));
          await rows("insert into saved_suppliers(org,supplier) values($1,$2) on conflict do nothing", org, id());
          return { ok: true };
        case "unsave_supplier":
          allow(buyer);
          await rows("delete from saved_suppliers where org=$1 and supplier=$2", org, id());
          return { ok: true };
        case "suspend":
        case "restore": {
          allow(me.role === "admin");
          const [from, to] = action === "suspend" ? ["verified", "suspended"] : ["suspended", "verified"];
          conflict(
            await one(
              "update organizations set status=$1 where id=$2 and status=$3 and kind!='platform' returning id",
              to,
              id(),
              from,
            ),
          );
          return event("business_" + (action === "suspend" ? "suspended" : "restored"), id());
        }
        case "edit_listing": {
          allow(seller);
          const category = str("category");
          check(["Physical", "Digital", "SaaS", "Service"].includes(category));
          conflict(
            await one(
              "update listings set title=$1,category=$2,details=$3,price=$4,minimum=$5 where id=$6 and org=$7 and removed is null returning id",
              str("title", 90),
              category,
              str("details"),
              num("price"),
              num("minimum"),
              id(),
              org,
            ),
          );
          return event("product_updated", id());
        }
        case "remove_listing":
          allow(seller);
          conflict(
            await one(
              "update listings set visible=false,removed=now() where id=$1 and org=$2 and removed is null returning id",
              id(),
              org,
            ),
          );
          return event("product_removed", id());
        case "lead": {
          allow(buyer);
          check(
            body.consent === true,
            400,
            "Confirm sharing your email with this supplier",
          );
          const item = await one(
            "select id,campaign from catalog where id=$1",
            num("listing"),
          );
          conflict(item);
          if (body.campaign != null)
            conflict(num("campaign") === item.campaign);
          const lead = await one(
            "insert into leads(buyer,listing,note,campaign,contact,consent_at) values($1,$2,$3,$4,$5,now()) returning id",
            org,
            item.id,
            str("note"),
            body.campaign ?? null,
            me.id,
          );
          await event("inquiry_submitted", lead.id);
          await event("lead_created", lead.id);
          return lead;
        }
        case "qualify":
          allow(seller);
          allow(
            await one(
              "update leads set qualified=true from listings l where leads.id=$1 and leads.listing=l.id and l.org=$2 and not qualified returning leads.id",
              id(),
              org,
            ),
          );
          return event("lead_qualified", id());
        case "rfq": {
          allow(buyer);
          const r = await one(
            "insert into requests(buyer,title,qty,expires) values($1,$2,$3,now()+$4*interval '1 day') returning id",
            org,
            str("title"),
            num("qty"),
            body.days === undefined ? 30 : num("days", 1, 90),
          );
          await event("rfq_created", r.id);
          return r;
        }
        case "quote": {
          allow(seller);
          const rid = num("request");
          conflict(await one("select 1 where lock_request($1)", rid));
          const q = await one(
            "insert into quotes(request,supplier,total,terms,expires,freight) values($1,$2,$3,$4,now()+$5*interval '1 day',$6) returning id",
            rid,
            org,
            num("total"),
            str("terms"),
            num("days", 1, 90),
            body.freight === undefined ? 0 : num("freight", 0, num("total")),
          );
          await event("quotation_submitted", q.id);
          return q;
        }
        case "revise_quote": {
          allow(seller);
          const rid = num("request");
          conflict(await one("select 1 where lock_request($1)", rid));
          const old = await one("select * from quotes where request=$1 and supplier=$2", rid, org);
          conflict(old);
          await rows(
            "insert into quote_revisions(quote,revision,total,freight,terms,expires) values($1,$2,$3,$4,$5,$6)",
            old.id,
            old.revision,
            old.total,
            old.freight,
            old.terms,
            old.expires,
          );
          await rows(
            "update quotes set total=$2,terms=$3,expires=now()+$4*interval '1 day',freight=$5,revision=revision+1 where id=$1",
            old.id,
            num("total"),
            str("terms"),
            num("days", 1, 90),
            body.freight === undefined ? 0 : num("freight", 0, num("total")),
          );
          await event("quotation_revised", old.id);
          return { id: old.id };
        }
        case "export":
          allow(seller || buyer);
          return {
            organization: await one("select id,name,city,kind,status,bio from organizations where id=$1", org),
            listings: await rows("select id,title,category,details,price,minimum from listings where org=$1 and removed is null order by id", org),
            inquiries: await rows("select d.id,d.note,d.qualified from leads d left join listings l on l.id=d.listing where d.buyer=$1 or l.org=$1 order by d.id", org),
            requests: await rows("select id,title,qty,status from requests where buyer=$1 order by id", org),
            quotations: await rows("select q.id,q.request,q.total,q.freight,q.terms,q.revision from quotes q join requests r on r.id=q.request where q.supplier=$1 or r.buyer=$1 order by q.id", org),
            orders: await rows("select p.id,p.request,p.quote,p.created from orders p join quotes q on q.id=p.quote join requests r on r.id=p.request where q.supplier=$1 or r.buyer=$1 order by p.id", org),
          };
        case "accept": {
          allow(buyer);
          const q = await one(
            "select q.request,q.revision from quotes q join requests r on r.id=q.request where q.id=$1 and r.buyer=$2 and q.expires>clock_timestamp()",
            id(),
            org,
          );
          allow(q);
          conflict(
            await one(
              "update requests set status='ordered' where id=$1 and status='open' and expires>clock_timestamp() returning id",
              q.request,
            ),
          );
          // The request row is now locked. A revised price must not be accepted unseen.
          const current = (await one("select revision from quotes where id=$1", id())).revision;
          conflict(current === 1 ? (body.revision ?? 1) === 1 : body.revision === current);
          const order = await one(
            "insert into orders(request,quote) values($1,$2) returning id",
            q.request,
            id(),
          );
          await event("quotation_accepted", id());
          await event("order_created", order.id);
          return order;
        }
        case "refund_decide":
          allow(me.role === "admin");
          check(/^pay_[A-Za-z0-9]{1,100}$/.test(body.payment) && ["kept", "ended"].includes(body.decision));
          conflict((await one("select decide_refund($1,$2,$3) done", body.payment, body.decision, str("note"))).done);
          return event("refund_" + body.decision);
        case "provider_review_request":
        case "provider_review_decide":
          return lifecycleReview({ action, body, me, key: req.get("Idempotency-Key"), rows, one, check, allow, conflict, event, config: checkout });
        case "provider_checkout":
          return prepareCheckout({ body, me, key: req.get("Idempotency-Key"), rows, one, check, allow, conflict, config: checkout });
        case "billing":
          check(checkout.mode === "fixture", 409, "The local billing simulator is disabled");
          return billing({
            action,
            body,
            one,
            rows,
            event,
            me,
            check,
            allow,
            conflict,
            str,
            num,
            plans,
          });
        case "reconcile":
          check(checkout.mode === "fixture", 409, "Use provider settlement history");
          allow(owner);
          return reconcileBilling(rows, org);
        case "campaign": {
          allow(owner && verified);
          const listing = num("listing");
          allow(
            await one(
              "select id from catalog where org=$1 and id=$2",
              org,
              listing,
            ),
          );
          const c = await one(
            "insert into campaigns(org,listing,objective,audience,budget,days) values($1,$2,$3,$4,$5,$6) returning id",
            org,
            listing,
            str("objective"),
            str("audience"),
            num("budget"),
            num("days", 1, 90),
          );
          await event("campaign_requested", c.id);
          return c;
        }
        case "advance": {
          const c = await one(
            "select * from campaigns where id=$1 for update",
            id(),
          );
          const status = str("status");
          allow(
            c &&
              (["approved", "cancelled"].includes(status)
                ? owner && org === c.org
                : me.role === "ads"),
          );
          conflict(
            status === "cancelled"
              ? ["requested", "proposed", "approved"].includes(c.status)
              : {
                  requested: "proposed",
                  proposed: "approved",
                  approved: "active",
                  active: "completed",
                }[c.status] === status,
          );
          if (status === "active")
            conflict(
              await one("select id from catalog where id=$1", c.listing),
            );
          await rows(
            "update campaigns set status=$1,proposal=$2,started=case when $1='active' then now() else started end,spend=$3 where id=$4",
            status,
            status === "proposed" ? str("proposal") : c.proposal,
            status === "completed" ? num("spend", 0, c.budget) : 0,
            c.id,
          );
          if (status === "completed")
            await rows(
              "insert into campaign_ledger(campaign,amount,actor) values($1,$2,$3)",
              c.id,
              body.spend,
              me.id,
            );
          return event(
            "campaign_" + (status === "active" ? "activated" : status),
            c.id,
          );
        }
        default:
          check(false, 404, "Unknown action");
      }
    }
    const key = req.get("Idempotency-Key");
    const tracked =
      key &&
      me &&
      [
        "rfq",
        "lead",
        "campaign",
        "accept",
        "quote",
        "advance",
        "store",
        "list",
        "edit_listing",
        "remove_listing",
        "message",
        "revise_quote",
      ].includes(action);
    let response;
    if (tracked) {
      check(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          key,
        ),
      );
      const fingerprint = hash(JSON.stringify([action, body]));
      const prior = await one(
        "select fingerprint,response from receipts where org=$1 and actor=$2 and key=$3",
        org,
        me.id,
        key,
      );
      if (prior) {
        conflict(prior.fingerprint === fingerprint);
        response = prior.response;
      } else {
        response = (await execute()) || { ok: true };
        await rows(
          "insert into receipts(org,actor,key,fingerprint,response) values($1,$2,$3,$4,$5)",
          org,
          me.id,
          key,
          fingerprint,
          response,
        );
      }
    } else response = await execute();
    await rows("commit");
    if (token) res.cookie("cu", token, transport.cookie);
    if (["logout", "mfa_enable", "mfa_disable"].includes(action))
      res.clearCookie("cu", transport.clearCookie);
    res.json(response || { ok: true });
  } catch (e) {
    await rows("rollback");
    if (e.status === 403 && me) {
      await rows("begin");
      try {
        await rows("select set_config('growth.digest',$1,true)", digest);
        await context(me);
        await event(
          "denied",
          Number.isSafeInteger(req.body?.id) &&
            Math.abs(req.body.id) < 2147483647
            ? req.body.id
            : null,
        );
        await rows("commit");
      } catch (auditError) {
        await rows("rollback");
        throw auditError;
      }
    }
    if (e.code === "23514" && e.constraint === "seats")
      return res.status(409).json({ error: "All seats in this plan are used. Upgrade in Membership." });
    if (e.code === "23505")
      return res.status(409).json({ error: "This record already exists." });
    if (e.safe) return res.status(e.status).json({ error: e.message });
    throw e;
  } finally {
    client.release();
  }
});
app.use((err, req, res, _next) => {
  console.error(
    JSON.stringify({
      level: "error",
      code: err.code || err.type || "internal",
    }),
  );
  res
    .status(err.status === 413 ? 413 : err.status === 400 ? 400 : 500)
    .json({ error: "Could not process request" });
});
const dummy = await bcrypt.hash(randomBytes(24).toString("hex"), 11);
export { app, transport };
