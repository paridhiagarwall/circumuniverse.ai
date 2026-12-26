import { plans, effective } from "./db.js";
export async function readState(rows, user, query) {
  const me = user || null,
    org = me?.org,
    admin = me?.role === "admin",
    ads = me?.role === "ads",
    supplier = me?.kind === "supplier" && me.status === "verified";
  const page = Math.min(10000, Math.max(0, parseInt(query.page) || 0));
  const listings = await rows(
    `select l.*,o.name,o.bio,o.city,l.campaign is not null sponsored from catalog l join organizations o on o.id=l.org
 where l.visible and o.status='verified' and concat_ws(' ',title,details,category,name,city) ilike '%'||$1||'%' and ($2='' or category=$2) and ($3=0 or l.org=$3)
 order by sponsored desc,l.id desc limit 13 offset $4`,
    String(query.q || "").slice(0, 100),
    String(query.category || ""),
    Number(query.store) || 0,
    page * 12,
  );
  const base = {
    me,
    listings: listings.slice(0, 12),
    more: listings.length > 12,
    plans,
  };
  if (!me) return base;
  return {
    ...base,
    mine: supplier
      ? await rows(
          "select l.*,l.id in(select id from catalog) published from listings l where org=$1 order by id desc",
          org,
        )
      : [],
    leads: await rows(
      `select d.*,l.title,l.category,o.name,m.email from leads d join listings l on d.listing=l.id join organizations o on o.id=case when d.buyer=$1 then l.org else d.buyer end join members m on m.id=d.contact where d.buyer=$1 or l.org=$1 order by d.id desc`,
      org,
    ),
    requests: await rows(
      "select r.*,o.name from requests r join organizations o on r.buyer=o.id where buyer=$1 or ($2 and (r.status='open' or exists(select from quotes where request=r.id and supplier=$1))) order by id desc",
      org,
      supplier,
    ),
    quotes: await rows(
      "select q.*,o.name from quotes q join requests r on r.id=q.request join organizations o on o.id=q.supplier where supplier=$1 or buyer=$1 order by total",
      org,
    ),
    orders: await rows(
      "select p.*,q.total,r.title from orders p join quotes q on p.quote=q.id join requests r on r.id=p.request where supplier=$1 or buyer=$1 order by p.id desc",
      org,
    ),
    campaigns: await rows(
      `select c.*,l.title,o.name,count(d.id)::int leads,count(d.id) filter(where d.qualified)::int qualified from campaigns c join listings l on c.listing=l.id join organizations o on o.id=c.org left join leads d on d.campaign=c.id where c.org=$1 or $2 group by c.id,l.title,o.name order by c.id desc`,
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
          `select id,name,kind,status,city,${effective} plan from organizations where kind!='platform' order by id desc`,
        )
      : [],
    events: admin
      ? await rows("select * from events order by id desc limit 100")
      : [],
  };
}
