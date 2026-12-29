// Product catalog commands. Suppliers manage their own products. Buyers read only the published projection.
export const stockStates = ["in_stock", "made_to_order", "out_of_stock"];
export const billingUnits = ["once", "month", "year", "visit", "user"];
const categories = ["Physical", "Digital", "SaaS", "Service"];
const statuses = ["live", "over_limit", "archived", "held"];
const PAGE = 20, MAX = 2147483647;
const skuShape = /^[A-Za-z0-9][A-Za-z0-9 ._/#-]{0,39}$/;
const blank = (v) => v === undefined || v === null || (typeof v === "string" && !v.trim());
const seller = ({ me, allow }) => allow(me.kind === "supplier" && me.status === "verified" && ["owner", "sales"].includes(me.role));
const buyer = ({ me, allow }) => allow(me.kind === "buyer" && me.status === "verified");
const search = (v) => (typeof v === "string" && v.length <= 100 && !v.includes("\0") ? v.trim() : "");

function readText(check, v, max, message) {
  check(typeof v === "string" && v.trim() && v.trim().length <= max && !v.includes("\0"), 400, message);
  return v.trim();
}
// CSV cells arrive as text, so digits in a string count as a number.
function readWhole(check, v, message, min = 1, max = MAX) {
  const n = typeof v === "string" && /^\s*\d{1,10}\s*$/.test(v) ? Number(v) : v;
  check(Number.isInteger(n) && n >= min && n <= max, 400, message);
  return n;
}
function readSku(check, v, message = "Use up to 40 letters, digits or . _ / # - for each SKU") {
  const sku = typeof v === "string" ? v.trim() : v;
  check(typeof sku === "string" && skuShape.test(sku), 400, message);
  return sku;
}
function readChoice(check, v, choices, message) {
  if (blank(v)) return null;
  check(choices.includes(v), 400, message);
  return v;
}
function readList(check, v, max, message) {
  const list = v ?? [];
  check(Array.isArray(list) && list.length <= max && list.every((x) => x && typeof x === "object"), 400, message);
  return list;
}
const repeated = (list) => new Set(list.map((v) => v.toLowerCase())).size !== list.length;
const leadDays = (check, v) => (blank(v) ? null : readWhole(check, v, "Lead time is 0 to 365 days", 0, 365));

export function readDetail(body, check) {
  const attributes = readList(check, body.attributes, 12, "Add up to 12 attributes").map((a) => ({
    name: readText(check, a.name, 40, "Each attribute needs a name of up to 40 characters"),
    value: readText(check, a.value, 120, "Each attribute needs a value of up to 120 characters"),
  }));
  check(!repeated(attributes.map((a) => a.name)), 400, "Use each attribute name once");
  const tiers = readList(check, body.tiers, 5, "Add up to 5 price tiers").map((t) => ({
    minimum: readWhole(check, t.minimum, "Each price tier needs a whole minimum quantity"),
    price: readWhole(check, t.price, "Each price tier needs a whole unit price"),
  }));
  check(tiers.every((t, i) => !i || t.minimum > tiers[i - 1].minimum), 400, "Price tier quantities must increase");
  check(tiers.every((t, i) => !i || t.price <= tiers[i - 1].price), 400, "The unit price must not increase with quantity");
  const variants = readList(check, body.variants, 20, "Add up to 20 variants").map((v) => ({
    label: readText(check, v.label, 60, "Each variant needs a label of up to 60 characters"),
    sku: readSku(check, v.sku, "Each variant needs a SKU of up to 40 letters, digits or . _ / # -"),
    ...(blank(v.price) ? {} : { price: readWhole(check, v.price, "A variant price is a whole number of rupees") }),
  }));
  check(!repeated(variants.map((v) => v.label)) && !repeated(variants.map((v) => v.sku)), 400, "Use each variant label and SKU once");
  check(body.demo === undefined || typeof body.demo === "boolean", 400, "Check demo");
  return {
    sku: blank(body.sku) ? null : readSku(check, body.sku),
    lead_days: leadDays(check, body.lead_days),
    stock: readChoice(check, body.stock, stockStates, "Check the stock status"),
    billing_unit: readChoice(check, body.billing_unit, billingUnits, "Check the billing unit"),
    demo: body.demo ?? false,
    attributes, tiers, variants,
  };
}
const lower = (v) => (typeof v === "string" ? v.trim().toLowerCase() : v);
export function readRow(row, check) {
  check(row && typeof row === "object" && !Array.isArray(row), 400, "This row is empty");
  const category = categories.find((c) => c.toLowerCase() === lower(row.category));
  const unit = lower(row.billing_unit), stock = lower(row.stock);
  const product = {
    title: readText(check, row.title, 90, "Title needs 1 to 90 characters"),
    category,
    details: readText(check, row.details, 300, "Details need 1 to 300 characters"),
    price: readWhole(check, row.price, "Price is a whole number of rupees, without commas"),
    minimum: readWhole(check, row.minimum, "Minimum order is a whole number, without commas"),
    sku: blank(row.sku) ? null : readSku(check, row.sku),
    lead_days: leadDays(check, row.lead_days),
    stock: readChoice(check, typeof stock === "string" ? stock.replaceAll(" ", "_") : stock, stockStates, "Stock is in_stock, made_to_order or out_of_stock"),
    billing_unit: readChoice(check, typeof unit === "string" ? unit.replace(/^per[ _]/, "").replace(/^one[ _-]time$/, "once") : unit, billingUnits, "Billing unit is once, month, year, visit or user"),
  };
  check(category, 400, "Category is Physical, Digital, SaaS or Service");
  check(category !== "Physical" || !product.billing_unit, 400, "Billing unit applies to SaaS, Digital and Service only");
  return product;
}
// Turns a database rule into the sentence that a person can act on. Null means an unexpected failure.
function reason(error) {
  if (error.code === "23505") return error.constraint === "listing_details_sku" ? "Another product uses this SKU" : "Another product has this title";
  if (error.code === "23514") return error.message.includes("violates") ? "Check the supplied fields" : error.message;
  return error.safe ? error.message : null;
}
async function guarded(work, check) {
  try {
    return await work();
  } catch (error) {
    const message = !error.safe && reason(error);
    if (message) check(false, 409, message);
    throw error;
  }
}
const usage = (c) => c.one("select live,listings from my_limits()");
const roomFor = (c, live, limit) => c.check(live < limit, 409, "Listing limit reached. Upgrade in Membership.");
const publicProduct = `select l.id,l.org,l.title,l.category,l.details,l.price,l.minimum,l.sku,l.lead_days,l.stock,l.billing_unit,l.demo,l.attributes,l.tiers,l.variants,
 l.campaign is not null sponsored,image_version(l.id) image,o.name,o.city,s.average rating,s.total ratings
 from catalog_details l join directory o on o.id=l.org cross join lateral supplier_score(l.org) s`;

export const catalog = {
  async catalog_list(c) {
    seller(c);
    const { body } = c;
    const page = Math.min(1000, Math.max(0, Number.isInteger(body.page) ? body.page : 0));
    const found = await c.rows(
      `select * from (select l.id,l.title,l.category,l.details,l.price,l.minimum,d.sku,d.lead_days,d.stock,d.billing_unit,coalesce(d.demo,false) demo,
        coalesce(d.attributes,'[]') attributes,coalesce(d.tiers,'[]') tiers,coalesce(d.variants,'[]') variants,coalesce(d.version,0) version,
        case when l.held and not l.visible then 'held' when not l.visible then 'archived' when p.id is null then 'over_limit' else 'live' end status
        from listings l left join listing_details d on d.listing=l.id left join catalog p on p.id=l.id where l.org=$1 and l.removed is null) x
       where concat_ws(' ',title,category,sku,(select string_agg(v->>'sku',' ') from jsonb_array_elements(variants) v)) ilike '%'||$2||'%' and ($3='' or status=$3)
       order by id desc limit ${PAGE + 1} offset $4`,
      c.org, search(body.q), statuses.includes(body.status) ? body.status : "", page * PAGE);
    const { live, listings: limit } = await usage(c);
    return { products: found.slice(0, PAGE), more: found.length > PAGE, live, limit };
  },
  async catalog_save(c) {
    seller(c);
    const { one, check, org } = c, id = c.id(), version = c.num("version", 0);
    const d = readDetail(c.body, check);
    check(await one("select id from listings where id=$1 and org=$2 and removed is null", id, org), 404, "Product unavailable");
    const values = [id, org, d.sku, d.lead_days, d.stock, JSON.stringify(d.attributes), JSON.stringify(d.tiers), JSON.stringify(d.variants), d.billing_unit, d.demo];
    // Version 0 means that no detail exists yet.
    const saved = await guarded(() => version === 0
      ? one("insert into listing_details(listing,org,sku,lead_days,stock,attributes,tiers,variants,billing_unit,demo) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict(listing) do nothing returning version", ...values)
      : one("update listing_details set sku=$3,lead_days=$4,stock=$5,attributes=$6,tiers=$7,variants=$8,billing_unit=$9,demo=$10,version=version+1 where listing=$1 and org=$2 and version=$11 returning version", ...values, version), check);
    c.conflict(saved);
    await c.event("product_detail_saved", id);
    return { id, version: saved.version };
  },
  async catalog_archive(c) {
    seller(c);
    c.conflict(await c.one("update listings set visible=false where id=$1 and org=$2 and visible and removed is null returning id", c.id(), c.org));
    return c.event("product_archived", c.id());
  },
  async catalog_restore(c) {
    seller(c);
    c.conflict(await c.one("select id from listings where id=$1 and org=$2 and not visible and removed is null", c.id(), c.org));
    const { live, listings: limit } = await usage(c);
    roomFor(c, live, limit);
    c.conflict(await guarded(() => c.one("update listings set visible=true where id=$1 and org=$2 and not visible and removed is null returning id", c.id(), c.org), c.check));
    return c.event("product_restored", c.id());
  },
  async catalog_import(c) {
    seller(c);
    c.allow(c.me.bio);
    const { body, check, one, rows, org } = c;
    check(Array.isArray(body.rows) && body.rows.length > 0 && body.rows.length <= 200, 400, "Import 1 to 200 products at a time");
    const report = { added: 0, updated: 0, invalid: [] }, created = [], seen = new Map();
    let { live, listings: limit } = await usage(c);
    for (const [index, raw] of body.rows.entries()) {
      let open = false;
      try {
        const p = readRow(raw, check), key = p.sku?.toLowerCase();
        check(!key || !seen.has(key), 400, "This SKU is already in row " + seen.get(key));
        if (key) seen.set(key, index + 1);
        const known = key && (await one("select listing id from listing_details where org=$1 and lower(sku)=$2 and live", org, key));
        if (!known) roomFor(c, live, limit);
        // A savepoint keeps the good rows when the database refuses this one.
        await rows("savepoint import_row");
        open = true;
        const base = [p.title, p.category, p.details, p.price, p.minimum], detail = [p.lead_days, p.stock, p.billing_unit];
        if (known) {
          await rows("update listings set title=$3,category=$4,details=$5,price=$6,minimum=$7 where id=$1 and org=$2", known.id, org, ...base);
          // An empty optional cell keeps the current value.
          await rows("update listing_details set lead_days=coalesce($2,lead_days),stock=coalesce($3,stock),billing_unit=coalesce($4,billing_unit),version=version+1 where listing=$1", known.id, ...detail);
        } else {
          const item = await one("insert into listings(org,title,category,details,price,minimum) values($1,$2,$3,$4,$5,$6) returning id", org, ...base);
          await rows("insert into listing_details(listing,org,sku,lead_days,stock,billing_unit) values($1,$2,$3,$4,$5,$6)", item.id, org, p.sku, ...detail);
          created.push(item.id);
          live++;
        }
        await rows("release savepoint import_row");
        report[known ? "updated" : "added"]++;
      } catch (error) {
        const message = reason(error);
        if (!message) throw error;
        if (open) await rows("rollback to savepoint import_row");
        report.invalid.push({ row: index + 1, reason: message });
      }
    }
    await rows("insert into events(actor,org,action,target) select $1,$2,a,l.id from listings l cross join unnest(array['product_created','product_published']) a where l.id=any($3::int[]) and (l.visible or a='product_created')", c.me.id, org, created);
    await c.event("catalog_imported", report.added + report.updated);
    return report;
  },
  async catalog_export(c) {
    seller(c);
    await c.event("catalog_exported");
    return {
      products: await c.rows(
        "select l.title,l.category,l.details,l.price,l.minimum,d.sku,d.lead_days,d.stock,d.billing_unit,l.visible from listings l left join listing_details d on d.listing=l.id where l.org=$1 and l.removed is null order by l.id limit 5000",
        c.org),
    };
  },
  async catalog_product(c) {
    const product = await c.one(publicProduct + " where l.id=$1", c.id());
    c.check(product, 404, "Product unavailable");
    return { product };
  },
  async catalog_compare(c) {
    buyer(c);
    const { ids } = c.body;
    c.check(Array.isArray(ids) && ids.length >= 2 && ids.length <= 4 && new Set(ids).size === ids.length && ids.every((n) => Number.isInteger(n) && n > 0 && n <= MAX), 400, "Choose 2 to 4 different products");
    const products = await c.rows(publicProduct + " where l.id=any($1::int[]) order by array_position($1::int[],l.id)", ids);
    return { products, missing: ids.filter((id) => !products.some((p) => p.id === id)) };
  },
  async save_product(c) {
    buyer(c);
    c.check(await c.one("select id from catalog where id=$1", c.id()), 404, "Product unavailable");
    const { n } = await c.one("select count(*)::int n from saved_products s join catalog l on l.id=s.listing where s.org=$1 and s.listing<>$2", c.org, c.id());
    c.check(n < 100, 409, "You can save up to 100 products. Remove one first.");
    await c.rows("insert into saved_products(org,listing) values($1,$2) on conflict do nothing", c.org, c.id());
    return { ok: true };
  },
  async unsave_product(c) {
    buyer(c);
    await c.rows("delete from saved_products where org=$1 and listing=$2", c.org, c.id());
    return { ok: true };
  },
  async saved_products(c) {
    buyer(c);
    const products = await c.rows(
      `select l.id,l.org,l.title,l.category,l.price,l.minimum,l.stock,l.billing_unit,o.name,o.city from saved_products s
       join catalog_details l on l.id=s.listing join directory o on o.id=l.org where s.org=$1 order by s.created desc,l.id desc limit 100`, c.org);
    // Only a number: the buyer must not see the title of an archived product.
    const { n } = await c.one("select count(*)::int n from saved_products where org=$1", c.org);
    return { products, unavailable: Math.max(0, n - products.length) };
  },
};
