import { marketplaceRowLock } from "./locks.js";
import { authPool, assertAuthRole } from "./auth-db.js";
import { verifyFactor, manageFactor } from "./mfa.js";
import { createTransport } from "./transport.js";
import { hostedTransport } from "./hosted.js";
import { SharedLimit, mailAllowed, signin } from "./limits.js";
import { enqueue } from "./outbox.js";
import { replayed } from "./replay.js";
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
import { exportData } from "./account.js";
import { console_ } from "./console.js";
import { engage } from "./engage.js";
import { subscriptions } from "./subscriptions.js";
import { planCatalog } from "./plans.js";
import { procurement } from "./procurement.js";
import { inbox } from "./inbox.js";
import { advertising } from "./advertising.js";
import { downloadFile, files } from "./files.js";
import { checkoutConfig, abandonCheckout, prepareCheckout } from "./provider-api.js";
import { paymentsPool, assertPaymentsRole } from "./payments-db.js";
import { verifyWebhook } from "./razorpay-webhook.js";
import { enqueueEvent } from "./provider-integration.js";
const missing = missingSettings();
if (missing.length) throw Error("Check settings: " + missing.join(", "));
const hosted = stage() === "preview";
// Local counters stay in memory. Hosted counters must survive across function instances.
const limit = (name, options) =>
  rateLimit({ windowMs: 60000, message: { error: "Too many requests. Wait a minute and try again." }, ...options, ...(hosted ? { store: new SharedLimit(pool, name) } : {}) });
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
  // The defaults allow styles and fonts from every https address. The pages use their own files, inline style values and one embedded font.
  helmet({ contentSecurityPolicy: { directives: { fontSrc: ["'self'", "data:"], styleSrc: ["'self'", "'unsafe-inline'"], upgradeInsecureRequests: hosted || process.env.GROWTH_TLS_CERT ? [] : null } } }),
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
app.get("/files/:id", limit("file", { limit: 300 }), downloadFile(pool));
app.use("/v1/listing_image", express.json({ limit: "420kb" }));
app.use(["/v1/file_upload", "/v1/evidence_upload"], express.json({ limit: "1400kb" }));
app.use(["/v1/crm_import", "/v1/catalog_import"], express.json({ limit: "200kb" }));
app.use(["/v1/journey_save", "/v1/journey_validate"], express.json({ limit: "100kb" }));
app.use(
  "/v1",
  limit("api", { limit: 500 }),
  express.json({ limit: "12kb" }),
);
const guessable = new Set(["register", "login", "recover", "reset", "join", "resend", "confirm", "mfa_start", "mfa_enable", "mfa_disable"]);
const authLimit = limit("auth", { limit: 40, message: { error: "Try again in one minute" } });
// The router decodes the name first, so another spelling of the path counts too.
app.all("/v1/:action", (req, res, next) => (guessable.has(req.params.action.toLowerCase()) ? authLimit(req, res, next) : next()));
function check(ok, status = 400, message = "Check the supplied fields") {
  if (!ok) throw Object.assign(new Error(message), { status, safe: true });
}
// PostgreSQL refuses these values itself: wrong type, null character, number or date out of range.
const malformed = ["22P02", "22P05", "22003", "22007", "22008", "22021", "22023"];
const hash = (value) => createHash("sha256").update(value).digest("hex");
app.post("/v1/track", async (req, res) => {
  const { name, page } = req.body ?? {};
  try {
    await pool.query("select count_site_event($1,$2)", [String(name), String(page)]);
  } catch (error) {
    if (!malformed.includes(error.code)) throw error;
    return res.status(400).json({ error: "Unknown event" });
  }
  res.status(204).end();
});
app.all("/v1/:action", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { action } = req.params;
  const authentication = [
    "register",
    "confirm",
    "resend",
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
  let me, token, bucket, device;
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
  const event = (name, target = null, detail = null) =>
    one(
      "insert into events(actor,org,action,target,detail) values($1,$2,$3,$4,$5)",
      me?.id,
      me?.org,
      name,
      target,
      detail,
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
    const body = req.body ?? {};
    check(typeof body === "object" && !Array.isArray(body));
    if (["login", "confirm"].includes(action) && typeof body.email === "string" && !body.email.includes("\0")) {
      // Counted before the password check and outside the transaction, so parallel guesses and refused ones count too.
      // A valid token has its own count, so wrong sign-ins of a stranger do not block the owner. All other tries share the count of the address.
      const secret = action === "confirm" ? hash(String(body.token).trim()) : "";
      bucket = secret && (await one("select token_waits($1,$2) ok", body.email.trim().toLowerCase().slice(0, 180), secret)).ok ? signin.confirmation(secret) : await signin.bucket(one, body.email.trim().toLowerCase().slice(0, 180), req.headers.cookie?.match(/(?:^|; *)cu-device=([0-9]+\.[a-f0-9]{64})(?:;|$)/)?.[1]);
      check((await one("select hits from hit_limit($1,$2)", bucket, signin.seconds)).hits <= signin.tries, 429, "Too many failed sign-ins for this account. Try again in 5 minutes.");
    }
    await rows(
      read ? "begin isolation level repeatable read read only" : "begin",
    );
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
    if (!read && me && req.get("X-Member") && req.get("X-Member") !== String(me.id)) {
      res.set("X-Account", "other");
      check(false, 409, "Another account is signed in in this browser now. Nothing was saved. The page shows that account.");
    }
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
    const can = (permission) => me.permissions.includes(permission);
    async function execute() {
      if (read) return readState(rows, me, req.query);
      if (action.startsWith("mfa_")) {
        check(me, 401, "Sign in first");
        return manageFactor({ action, body, me, one, rows, check, str });
      }
      check(body.currency === undefined || body.currency === "INR");
      if (
        action === "join" ||
        ["invite", "revoke"].includes(action)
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
          device = target?.id;
        }
        return recovery({ action, body, one, rows, check, str, allowed: (email) => mailAllowed(rows, email, "recover") });
      }
      if (action === "resend") {
        // Always the same answer. Only a business that waits for its confirmation gets a message.
        const email = str("email", 180).toLowerCase(), member = await one("select id,org,role from members where email=$1 and not disabled", email);
        await rows("select set_config('growth.email',$1,true)", email);
        if (member) await context(member);
        if (member && (await one("select unconfirmed from organizations where id=$1", member.org))?.unconfirmed) await issueConfirmation(rows, member, email);
        // Every address counts one message. Otherwise the limit tells a business that invites this address whether it has an account.
        else await mailAllowed(rows, email, "confirm");
        return;
      }
      if (["login", "register", "confirm"].includes(action)) {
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
          const evidence = str("evidence", 160);
          me = await one(
            "select * from register_account($1,$2,$3,$4,$5)",
            str("name", 80),
            str("city", 60),
            kind,
            email,
            await bcrypt.hash(pass, 11),
          );
          if (!me) {
            // This address has an account. The answer is the same as for a new one, and only the owner learns the difference.
            if ((await mailAllowed(rows, email, "exists")) && (await one("select id from members where email=$1 and not disabled", email)))
              await enqueue(rows, { email, purpose: "exists" }, { email });
            return registered;
          }
          await context(me);
          await rows("insert into reviews(org,evidence) values($1,$2) on conflict(org) do update set evidence=excluded.evidence,submitted=now()", me.org, evidence);
          await issueConfirmation(rows, me, email);
          if (me.created) {
            await event("organization_created", me.org);
            await event("business_verification_submitted", me.org);
            await event("user_registered", me.id);
          }
          return registered;
        } else {
          me = await one(
            "select id,org,hash,email,role from members where email=$1 and not disabled",
            email,
          );
          check(
            (await bcrypt.compare(pass, me?.hash || dummy)) && me,
            401,
            badSignIn,
          );
          // Locked only now. A lock before the slow check makes two guesses for a known address wait for each other, and the time tells it.
          check(await one("select id from members where id=$1 and hash=$2 and not disabled for update", me.id, me.hash), 401, badSignIn);
        }
        await context(me);
        // The right password for a business that waits looks like a wrong one. Otherwise a stranger who registers an address could test it.
        const { unconfirmed } = await one("select unconfirmed from organizations where id=$1", me.org);
        if (action === "confirm") {
          const name = body.name ? str("name", 80) : null;
          check(unconfirmed && (await one("select confirm_account($1,$2,$3) ok", me.id, hash(str("token", 64)), name)).ok, 401, badSignIn);
        } else check(!unconfirmed, 401, badSignIn);
        await verifyFactor(me, body, check, one);
        await rows("select clear_limit($1)", bucket);
        device = me.id;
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
        if (action === "confirm") await event("contact_confirmed", me.org);
        return;
      }
      check(me, 401, "Sign in first");
      if (Object.hasOwn(features, action))
        return features[action]({ me, org, can, body, one, rows, event, check, allow, conflict, str, num, id, checkout });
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
          allow(can("businesses.verify"));
          const status = action === "verify" ? "verified" : "rejected";
          conflict(
            await one(
              // A business that nobody confirmed is not in the queue. A decision about it would reach the real owner of the address.
              "update organizations set status=$1 where id=$2 and status='pending' and not unconfirmed returning id",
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
          allow(can("listings.moderate"));
          conflict(
            await one(
              "update listings set visible=false,hold_reason=$2 where id=$1 and visible returning id",
              id(),
              str("reason"),
            ),
          );
          return event("listing_hidden", id(), str("reason"));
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
            "insert into listings(org,title,category,details,price,minimum) values($1,$2,$3,$4,$5,$6) returning id,held",
            org,
            str("title", 90),
            category,
            str("details"),
            num("price"),
            num("minimum"),
          );
          await event("product_created", item.id);
          if (!item.held) await event("product_published", item.id);
          return item;
        }
        case "read_notifications":
          allow(seller || buyer);
          await rows(
            "update notifications set read=now() where org=$1 and (id=$2 or (id<$2 and not $3)) and read is null",
            org,
            id(),
            body.one === true,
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
          // One step for administrators only. Security staff use approval_request.
          allow(me.role === "admin" && can("accounts.suspend"));
          const [from, to] = action === "suspend" ? ["verified", "suspended"] : ["suspended", "verified"];
          const reason = action === "suspend" ? str("reason") : null;
          conflict(
            await one(
              "update organizations set status=$1,suspension_reason=$4 where id=$2 and status=$3 and kind!='platform' returning id",
              to,
              id(),
              from,
              reason,
            ),
          );
          return event("business_" + (action === "suspend" ? "suspended" : "restored"), id(), reason);
        }
        case "edit_listing": {
          allow(seller);
          const category = str("category");
          check(["Physical", "Digital", "SaaS", "Service"].includes(category));
          const item = await one(
            "update listings set title=$1,category=$2,details=$3,price=$4,minimum=$5 where id=$6 and org=$7 and removed is null and version=coalesce($8,version) returning held",
            str("title", 90),
            category,
            str("details"),
            num("price"),
            num("minimum"),
            id(),
            org,
            // The form sends the version it shows, so a colleague's later edit is not lost.
            body.version === undefined ? null : num("version"),
          );
          conflict(item);
          await event("product_updated", id());
          return item;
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
        case "qualify":
          allow(seller);
          allow(await one("select d.id from leads d join listings l on l.id=d.listing where d.id=$1 and l.org=$2", id(), org));
          conflict(
            await one(
              "update leads set qualified=true from listings l where leads.id=$1 and leads.listing=l.id and l.org=$2 and not qualified returning leads.id",
              id(),
              org,
            ),
          );
          return event("lead_qualified", id());
        // Works for a suspended business too: these are its own records.
        case "export":
          return exportData({ body, me, one, check, allow, event });
        case "refund_decide":
          // One step for administrators only. Finance uses approval_request.
          allow(me.role === "admin" && can("billing.decide"));
          check(/^pay_[A-Za-z0-9]{1,100}$/.test(body.payment) && ["kept", "ended"].includes(body.decision));
          conflict((await one("select decide_refund($1,$2,$3) done", body.payment, body.decision, str("note"))).done);
          return event("refund_" + body.decision);
        case "provider_review_request":
        case "provider_review_decide":
          return lifecycleReview({ action, body, me, key: req.get("Idempotency-Key"), rows, one, check, allow, conflict, event, config: checkout });
        case "provider_checkout_abandon":
          return abandonCheckout({ body, me, one, check, allow, conflict, event, config: checkout });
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
        default:
          check(false, 404, "Unknown action");
      }
    }
    const key = req.get("Idempotency-Key");
    const tracked =
      key &&
      me &&
      replayed.has(action);
    let response;
    if (tracked) {
      check(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          key,
        ),
      );
      const fingerprint = hash(JSON.stringify([action, body])), access = hash(JSON.stringify([me.role, me.status, me.permissions]));
      const prior = await one(
        "select fingerprint,response from receipts where org=$1 and actor=$2 and key=$3",
        org,
        me.id,
        key,
      );
      if (prior) {
        const [print, was] = prior.fingerprint.split(":");
        conflict(print === fingerprint);
        // The answer belongs to the access that the person had then.
        allow(was === access);
        response = prior.response;
      } else {
        response = (await execute()) || { ok: true };
        await rows(
          "insert into receipts(org,actor,key,fingerprint,response) values($1,$2,$3,$4,$5)",
          org,
          me.id,
          key,
          fingerprint + ":" + access,
          response,
        );
      }
    } else response = await execute();
    await rows("commit");
    if (token) res.cookie("cu", token, transport.cookie);
    if (device) res.cookie("cu-device", signin.device(device), { ...transport.cookie, maxAge: 180 * 86400000 });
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
          action.slice(0, 60),
        );
        await rows("commit");
      } catch (auditError) {
        await rows("rollback");
        // Without its session (two administrators remove each other at once), the member cannot write the record.
        if (auditError.code !== "42501") throw auditError;
        console.error(JSON.stringify({ level: "warn", code: "denied_not_recorded", member: me.id, action: action.slice(0, 60) }));
      }
    }
    if (e.code === "23514" && e.constraint === "seats")
      return res.status(409).json({ error: "All seats in this plan are used. Upgrade in Membership." });
    // A supplier cannot use a title again that staff hid. Triggers write these sentences for people.
    if (e.code === "23514" && ["list", "edit_listing"].includes(action) && !e.message.includes("violates"))
      return res.status(409).json({ error: e.message });
    if (malformed.includes(e.code)) return res.status(400).json({ error: "Check the supplied fields" });
    if (e.code === "23505" && action === "register")
      return res.status(409).json({ error: "This business name is registered already. If it is your account, sign in. If not, use another name." });
    if (e.code === "23505" && action === "confirm")
      return res.status(409).json({ error: "Another business has this name. Enter another name and confirm again." });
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
// Exactly the same for a new address and for one that has an account.
const registered = Object.freeze({ ok: true, next: "check_email" });
const badSignIn = "Invalid credentials. If you registered recently, confirm your email first.";
const dummy = await bcrypt.hash(randomBytes(24).toString("hex"), 11);
export { app, transport };
