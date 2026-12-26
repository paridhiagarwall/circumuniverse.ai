import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { pool, plans, effective } from "./db.js";
import { readState } from "./state.js";
const app = express();
app.use(
  helmet(),
  express.static(new URL("../../growth/dist/", import.meta.url).pathname),
);
app.get("/health", async (req, res) => {
  await pool.query("select 1 from organizations limit 1");
  res.json({ ok: true });
});
app.use(
  "/v1",
  rateLimit({ limit: 500, windowMs: 60000, message: { error: "Slow down" } }),
  express.json({ limit: "12kb" }),
);
app.use(
  ["/v1/register", "/v1/login"],
  rateLimit({
    limit: 40,
    windowMs: 60000,
    message: { error: "Try again in one minute" },
  }),
);
function check(ok, status = 400, message = "Check the supplied fields") {
  if (!ok) throw Object.assign(new Error(message), { status, safe: true });
}
const hash = (value) => createHash("sha256").update(value).digest("hex");
app.all("/v1/:action", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const client = await pool.connect();
  const rows = async (sql, ...args) => (await client.query(sql, args)).rows;
  const one = async (...args) => (await rows(...args))[0];
  const { action } = req.params;
  let me, token;
  const digest = hash(
    req.headers.cookie?.match(/(?:^|; *)cu=([a-f0-9]{64})(?:;|$)/)?.[1] || "",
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
    me = await one(
      `select m.id,m.email,m.role,o.id org,o.name,o.city,o.kind,o.status,o.bio,${effective} plan,o.revision,o.ends from sessions s join members m on s.member=m.id join organizations o on m.org=o.id where digest=$1 and expires>now() ${read ? "" : "for update of o"}`,
      digest,
    );
    const body = req.body || {};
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
      check(body.currency === undefined || body.currency === "INR");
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
        if (action === "register") {
          const kind = str("kind");
          check(["supplier", "buyer"].includes(kind));
          const o = await one(
            "insert into organizations(name,city,kind) values($1,$2,$3) returning id",
            str("name", 80),
            str("city", 60),
            kind,
          );
          me = await one(
            "insert into members(org,role,email,hash) values($1,$2,$3,$4) returning id,org",
            o.id,
            kind === "supplier" ? "owner" : "buyer",
            email,
            await bcrypt.hash(pass, 11),
          );
          await event("organization_created", o.id);
          await event("business_verification_submitted", o.id);
          await event("user_registered", me.id);
        } else {
          me = await one(
            "select id,org,hash from members where email=$1",
            email,
          );
          check(
            (await bcrypt.compare(pass, me?.hash || dummy)) && me,
            401,
            "Invalid credentials",
          );
        }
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
        return;
      }
      check(me, 401, "Sign in first");
      switch (action) {
        case "logout":
          await rows("delete from sessions where digest=$1", digest);
          return;
        case "verify":
          allow(me.role === "admin");
          conflict(
            await one(
              "update organizations set status='verified' where id=$1 and status='pending' returning id",
              id(),
            ),
          );
          return event("business_verified", id());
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
          await rows(
            "update organizations set bio=$1 where id=$2",
            str("bio"),
            org,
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
            ).n < plans[me.plan][1],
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
        case "lead": {
          allow(buyer);
          const item = await one(
            "select id,campaign from catalog where id=$1",
            num("listing"),
          );
          conflict(item);
          if (body.campaign != null)
            conflict(num("campaign") === item.campaign);
          const lead = await one(
            "insert into leads(buyer,listing,note,campaign,contact) values($1,$2,$3,$4,$5) returning id",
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
            "insert into requests(buyer,title,qty) values($1,$2,$3) returning id",
            org,
            str("title"),
            num("qty"),
          );
          await event("rfq_created", r.id);
          return r;
        }
        case "quote": {
          allow(seller);
          const rid = num("request");
          conflict(
            await one(
              "select id from requests where id=$1 and status='open' for update",
              rid,
            ),
          );
          const q = await one(
            "insert into quotes(request,supplier,total,terms,expires) values($1,$2,$3,$4,now()+$5*interval '1 day') returning id",
            rid,
            org,
            num("total"),
            str("terms"),
            num("days", 1, 90),
          );
          await event("quotation_submitted", q.id);
          return q;
        }
        case "accept": {
          allow(buyer);
          const q = await one(
            "select q.request from quotes q join requests r on r.id=q.request where q.id=$1 and r.buyer=$2 and q.expires>clock_timestamp()",
            id(),
            org,
          );
          allow(q);
          conflict(
            await one(
              "update requests set status='ordered' where id=$1 and status='open' returning id",
              q.request,
            ),
          );
          const order = await one(
            "insert into orders(request,quote) values($1,$2) returning id",
            q.request,
            id(),
          );
          await event("quotation_accepted", id());
          await event("order_created", order.id);
          return order;
        }
        case "billing": {
          allow(owner);
          const plan = str("plan"),
            outcome = str("outcome");
          check(
            Object.hasOwn(plans, plan) &&
              (plan === "Free"
                ? outcome === "cancelled"
                : ["paid", "failed"].includes(outcome)),
          );
          conflict(num("revision", 0) === me.revision && plan !== me.plan);
          const payment = await one(
            "insert into payments(org,plan,amount,revision,outcome) values($1,$2,$3,$4,$5) returning id",
            org,
            plan,
            plans[plan][0],
            me.revision,
            outcome,
          );
          await rows(
            "update organizations set revision=revision+1 where id=$1",
            org,
          );
          if (outcome !== "failed")
            await rows(
              "update organizations set plan=$1, ends=case when $1='Free' then null else now()+interval '1 month' end where id=$2",
              plan,
              org,
            );
          return event(
            outcome === "failed"
              ? "payment_failed"
              : plan === "Free"
                ? "subscription_cancelled"
                : me.plan === "Free"
                  ? "subscription_started"
                  : plan === "Scale"
                    ? "subscription_upgraded"
                    : "subscription_downgraded",
            payment.id,
          );
        }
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
          return event(
            "campaign_" + (status === "active" ? "activated" : status),
            c.id,
          );
        }
        default:
          check(false, 404, "Unknown action");
      }
    }
    const response = await execute();
    await rows("commit");
    if (token)
      res.cookie("cu", token, {
        httpOnly: true,
        sameSite: "strict",
        maxAge: 28800000,
      });
    if (action === "logout") res.clearCookie("cu");
    res.json(response || { ok: true });
  } catch (e) {
    await rows("rollback");
    if (e.status === 403)
      await event(
        "denied",
        Number.isSafeInteger(req.body?.id) && Math.abs(req.body.id) < 2147483647
          ? req.body.id
          : null,
      );
    if (e.code === "23505")
      return res.status(409).json({ error: "This record already exists." });
    if (e.safe) return res.status(e.status).json({ error: e.message });
    throw e;
  } finally {
    client.release();
  }
});
app.use((err, req, res, next) => {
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
app.listen(4317, process.env.HOST || "127.0.0.1", () =>
  console.log("Growth sandbox on 4317"),
);
