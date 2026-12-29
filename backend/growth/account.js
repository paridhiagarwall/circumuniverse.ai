// Account recovery, hidden products, export and closure. SQL in 034.sql enforces the same rules again.
export const accountAccess = {
  authenticator_reset_ask: "owner",
  closure_terms: "owner",
  closure_request: "owner",
  closure_withdraw: "owner",
  closures_list: "accounts.suspend",
  closure_decline: "accounts.suspend",
  hidden_products: "customer",
  listing_review_ask: "customer",
  held_listings: "listings.moderate",
  listing_show: "listings.moderate",
};
// Shown before the owner asks. Keep it equal to what close_business() and erase_members() do.
export const closureTerms = {
  ends: [
    "Nobody in your business can sign in.",
    "Your products leave the marketplace and your open requests end.",
    "Nobody can open the account again.",
  ],
  kept: [
    { records: "Quotations, orders, messages and ratings", why: "They also belong to the other business in the deal." },
    { records: "Payments and subscription records", why: "Accounting needs them." },
    { records: "The verification record with its documents, and the activity record", why: "They show who did what if a dispute starts later." },
    { records: "Contacts, deals, tasks and support tickets", why: "Automatic removal does not exist yet. Nobody outside the marketplace staff can open them." },
  ],
  erased: "The email address and password of every member. Two staff members must agree to this step after the closure.",
  period: "The time we keep these records is not decided yet.",
};
const PAGE = 500;
export async function exportData({ body, me, one, check, allow, event }) {
  allow(me && me.kind !== "platform" && ["owner", "sales", "buyer"].includes(me.role));
  const { section = null, start = 0 } = body;
  check(section === null || (typeof section === "string" && /^[a-z_]{1,40}$/.test(section)), 400, "Check section");
  check(Number.isInteger(start) && start >= 0 && start <= 100000000, 400, "Check start");
  try {
    const { data } = await one("select export_page($1,$2,$3) data", section, start, PAGE);
    if (!section) await event("data_exported");
    return data;
  } catch (error) {
    if (error.code === "22023") check(false, 400, error.message);
    throw error;
  }
}
const openTicket = async (c, subject) => {
  const { id } = await c.one("insert into tickets(org,author,subject) values($1,$2,$3) returning id", c.org, c.me.id, subject.slice(0, 160));
  await c.rows("insert into ticket_messages(ticket,org,author,staff,internal,body) values($1,$2,$3,false,false,$4)", id, c.org, c.me.id, c.str("body", 2000));
  await c.event("ticket_opened", id);
  return id;
};
export const accountCommands = {
  async authenticator_reset_ask(c) {
    const member = await c.one("select email from invitations where org=$1 and accepted=$2 and revoked is null", c.org, c.num("member"));
    c.check(member, 404, "Member unavailable");
    return { ticket: await openTicket(c, "Lost authenticator: " + member.email) };
  },
  closure_terms: async () => closureTerms,
  closure_request: (c) => c.one("select closure_request($1) id", c.str("reason")),
  async closure_withdraw(c) {
    c.conflict((await c.one("select closure_withdraw() done")).done);
    return { ok: true };
  },
  closures_list: async (c) => ({ closures: (await c.one("select closures_list() data")).data }),
  async closure_decline(c) {
    c.conflict((await c.one("select closure_decline($1,$2) done", c.id(), c.str("reason"))).done);
    return { ok: true };
  },
  hidden_products: async (c) => ({
    products: await c.rows(
      `select l.id,l.title,l.hold_reason reason,t.created asked from listings l left join tickets t on t.id=l.hold_ticket and t.status<>'closed'
       where l.org=$1 and l.held and not l.visible and l.removed is null order by l.id desc limit 100`, c.org),
  }),
  async listing_review_ask(c) {
    const product = await c.one("select title from listings where id=$1 and org=$2", c.id(), c.org);
    c.check(product, 404, "Product unavailable");
    const ticket = await openTicket(c, "Review of a hidden product: " + product.title);
    const { done } = await c.one("select listing_review_ask($1,$2) done", c.id(), ticket);
    c.check(done, 409, "This product is not hidden by staff, or a review is already open");
    return { ticket };
  },
  held_listings: async (c) => ({ listings: await c.rows("select * from held_listings()") }),
  async listing_show(c) {
    c.conflict(await c.one("update listings set visible=true where id=$1 and held and not visible and removed is null returning id", c.id()));
    return c.event("listing_shown", c.id());
  },
};
