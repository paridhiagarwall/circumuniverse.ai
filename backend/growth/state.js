import { plans, effective } from "./db.js";
export async function readState(rows, user, query) {
  const me = user || null,
    org = me?.org,
    admin = me?.role === "admin",
    ads = me?.role === "ads",
    supplier = me?.kind === "supplier" && me.status === "verified";
  const page = Math.min(10000, Math.max(0, parseInt(query.page) || 0));
  const listings = await rows(
    `select l.*,o.name,o.bio,o.city,l.campaign is not null sponsored from catalog l join directory o on o.id=l.org
 where l.visible and o.status='verified' and concat_ws(' ',title,details,category,name,city) ilike '%'||$1||'%' and ($2='' or category=$2) and ($3=0 or l.org=$3)
 order by sponsored desc,l.id desc limit 13 offset $4`,
    String(query.q || "").slice(0, 100),
    String(query.category || ""),
    /^[0-9]{1,9}$/.test(query.store) ? Number(query.store) : 0,
    page * 12,
  );
  const base = {
    me,
    listings: listings.slice(0, 12),
    more: listings.length > 12,
    plans,
  };
  if (!me) return base;
  const review = (
    await rows(
      "select version,reason,submitted,decided,confirmed from reviews where org=$1",
      org,
    )
  )[0];
  return {
    ...base,
    review,
    invitations:
      me.role === "owner"
        ? await rows(
            "select id,email,expires,accepted,revoked from invitations where org=$1 order by id desc limit 100",
            org,
          )
        : [],
    mine: supplier
      ? await rows(
          "select l.*,l.id in(select id from catalog) published from listings l where org=$1 order by id desc",
          org,
        )
      : [],
    leads: await rows(
      `select d.*,l.title,l.category,o.name,contact_email(d.id) email from leads d join listing_labels l on d.listing=l.id join directory o on o.id=case when d.buyer=$1 then l.org else d.buyer end where d.buyer=$1 or l.org=$1 order by d.id desc`,
      org,
    ),
    requests: await rows(
      "select r.*,o.name,case when r.status='open' and r.expires<=now() then 'expired' else r.status end status from requests r join directory o on r.buyer=o.id where buyer=$1 or ($2 and (r.status='open' or exists(select from quotes where request=r.id and supplier=$1))) order by id desc",
      org,
      supplier,
    ),
    quotes: await rows(
      "select q.*,o.name from quotes q join requests r on r.id=q.request join directory o on o.id=q.supplier where supplier=$1 or buyer=$1 order by total",
      org,
    ),
    orders: await rows(
      "select p.*,q.total,r.title from orders p join quotes q on p.quote=q.id join requests r on r.id=p.request where supplier=$1 or buyer=$1 order by p.id desc",
      org,
    ),
    campaigns: await rows(
      `select c.*,l.title,o.name,coalesce(d.leads,0) leads,coalesce(d.qualified,0) qualified from campaigns c join listing_labels l on c.listing=l.id join directory o on o.id=c.org left join campaign_counts d on d.campaign=c.id where c.org=$1 or $2 order by c.id desc`,
      org,
      ads || admin,
    ),
    payments:
      me.role === "owner" || admin
        ? await rows(
            "select * from payments where org=$1 or $2 order by id desc",
            org,
            admin,
          )
        : [],
    organizations: admin
      ? await rows(
          `select o.id,name,kind,status,city,${effective} plan,r.evidence,r.reason,r.version,r.confirmed from organizations o left join reviews r on r.org=o.id where kind!='platform' order by o.id desc`,
        )
      : [],
    events: admin
      ? await rows("select * from events order by id desc limit 100")
      : [],
  };
}
