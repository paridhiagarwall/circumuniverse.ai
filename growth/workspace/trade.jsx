import { toHash } from "../route.js";
import { categories as cats, noFilter, rolesOf } from "./common.js";
import { StageMark } from "./StageMark.jsx";
import { Field, day, money } from "./ui.jsx";
export function Storefront({ me, data, busy, act, fail, form, button }) {
  const { mine } = data;
  const { owner, verified } = rolesOf(me);
  function upload(id, input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > 300000) return fail("Use an image up to 300 KB");
    const reader = new FileReader();
    reader.onload = () => act("listing_image", { id, mime: file.type, data: reader.result.split(",")[1] }, null, "Image saved");
    reader.readAsDataURL(file);
  }
  return (
    <>
      {!verified ? (
        <p>{me.status === "suspended" ? "Your storefront is closed while your business is suspended." : "Your storefront opens after business approval."}</p>
      ) : (
        <>
          {owner && (
            <section>
              <h2>{me.name}</h2>
              {form(
                "store",
                "Publish storefront",
                <Field name="bio" label="Business description" defaultValue={me.bio || ""} key={me.store_version} />,
                { version: me.store_version },
              )}
            </section>
          )}
          {me.bio && (
            <section>
              <h2>Publish a listing</h2>
              {form(
                "list",
                "Publish listing",
                <>
                  <Field name="title" label="Offering" maxLength={90} />
                  <Field name="category" label="Type" options={cats} />
                  <Field name="details" label="Specifications or licence terms" />
                  <Field name="price" label="Unit price (₹)" type="number" />
                  <Field name="minimum" label="Minimum units" type="number" defaultValue={1} />
                </>,
              )}
            </section>
          )}
          {mine.map((l) => (
            <section key={l.id}>
              {l.title} · {money(l.price)} · {l.published ? "Published" : "Hidden"}
              <details>
                <summary>Edit listing</summary>
                <div key={JSON.stringify([l.title, l.category, l.details, l.price, l.minimum])}>
                  {form(
                    "edit_listing",
                    "Save changes",
                    <>
                      <Field name="title" label="Offering" maxLength={90} defaultValue={l.title} />
                      <Field name="category" label="Type" options={cats} defaultValue={l.category} />
                      <Field name="details" label="Specifications or licence terms" defaultValue={l.details} />
                      <Field name="price" label="Unit price (₹)" type="number" defaultValue={l.price} />
                      <Field name="minimum" label="Minimum units" type="number" defaultValue={l.minimum} />
                    </>,
                    { id: l.id },
                    null,
                    "Listing updated",
                  )}
                </div>
              </details>
              <label>
                Listing image (PNG, JPEG or WebP, up to 300 KB)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={busy}
                  onChange={(e) => upload(l.id, e.target)}
                />
              </label>
              {button(
                "Delete listing",
                "remove_listing",
                { id: l.id },
                "Listing deleted",
                "Delete " + l.title + "? Buyers will no longer see it.",
              )}
            </section>
          ))}
        </>
      )}
    </>
  );
}
export function Requests({ me, data, busy, page, filter, move, form, button }) {
  const { requests, quotes } = data;
  const { buyer, seller } = rolesOf(me);
  return (
    <>
      {buyer && (
        <section>
          <h2>Request for quotation</h2>
          {form(
            "rfq",
            "Post request",
            <>
              <Field label="Specifications, delivery city and deadline" name="title" />
              <Field type="number" label="Quantity" name="qty" />
              <Field type="number" label="Open for days" name="days" defaultValue={30} max={90} />
            </>,
            {},
            null,
            "Shared with verified suppliers",
          )}
        </section>
      )}
      {requests.map((r) => {
        const offers = quotes.filter((q) => q.request === r.id);
        return (
          <section key={r.id}>
            <small>
              {r.name} · {r.status}
            </small>
            <h2>{r.title}</h2>
            <p>
              {r.qty} units · Closes {day(r.expires)}
            </p>
            <p>Quotes shown are from the current quotes page, ordered by total.</p>
            <button
              disabled={busy}
              onClick={() =>
                move(page, {
                  ...filter,
                  quotesRequest: r.id,
                  quotesCursor: "",
                })
              }
            >
              Show quotes for this request
            </button>
            {offers.map((q) => (
              <article key={q.id}>
                <hr />
                <strong>
                  {q.name} · {money(q.total)} total
                </strong>
                <p>
                  {q.terms} · Freight included {money(q.freight)} · Valid until {day(q.expires)}
                  {q.revision > 1 ? " · Revision " + q.revision : ""}
                </p>
                {seller && r.status === "open" && (
                  <details>
                    <summary>Revise quote</summary>
                    <div key={q.revision}>
                      {form(
                        "revise_quote",
                        "Send revision",
                        <>
                          <Field name="total" label="Delivered total (₹)" type="number" defaultValue={q.total} />
                          <Field name="freight" label="Freight included (₹)" type="number" min={0} defaultValue={q.freight} />
                          <Field name="terms" label="Lead time and terms" defaultValue={q.terms} />
                          <Field name="days" label="Valid for days" type="number" max={90} defaultValue={7} />
                        </>,
                        { request: r.id },
                        null,
                        "Quote revised",
                      )}
                    </div>
                  </details>
                )}
                {buyer &&
                  r.status === "open" &&
                  Date.parse(q.expires) > Date.now() &&
                  button(
                    "Accept quote",
                    "accept",
                    { id: q.id, revision: q.revision },
                    "Purchase order created",
                    "Confirm order for " + money(q.total) + "?",
                  )}
              </article>
            ))}
            {seller &&
              !r.has_quote &&
              r.status === "open" &&
              form(
                "quote",
                "Submit quote",
                <>
                  <Field name="total" label="Delivered total (₹)" type="number" />
                  <Field type="number" name="freight" label="Freight included (₹)" defaultValue={0} min={0} />
                  <Field name="terms" label="Lead time and terms" />
                  <Field name="days" label="Validity in days" type="number" defaultValue={14} max={90} />
                </>,
                { request: r.id },
              )}
          </section>
        );
      })}
      {!requests.length && <p>No requests yet.</p>}
    </>
  );
}
export function Leads({ me, data, form, button, move }) {
  const { leads } = data;
  const { buyer, seller } = rolesOf(me);
  return (
    <>
      <p>
        {leads.length} inquiries on this page · {leads.filter((l) => l.qualified).length} qualified on this page
      </p>
      {!leads.length && (
        <section className="empty">
          <h2>No inquiries yet</h2>
          <p>
            {buyer
              ? "Ask a supplier about an offer. The conversation then stays here."
              : "Buyers ask about your offers. Clear specifications and a price help them decide."}
          </p>
          <button onClick={() => move(buyer ? "Discover" : "Storefront")}>
            {buyer ? "Browse offers" : "Improve your offers"}
          </button>
        </section>
      )}
      {leads.map((l) => (
        <section key={l.id}>
          <small>
            {l.category === "SaaS" ? "Demo" : "Inquiry"} · {l.name}
          </small>
          <h2>{l.title}</h2>
          <p>{l.note}</p>
          <p>{l.email}</p>
          {l.messages?.length > 0 && (
            <ul className="thread" aria-label="Messages">
              {l.messages.map((m) => (
                <li key={m.id}>
                  <strong>{m.sender === me.org ? "You" : l.name}</strong> · {day(m.created)}
                  <p>{m.body}</p>
                </li>
              ))}
            </ul>
          )}
          {(seller || buyer) &&
            form(
              "message",
              "Send message",
              <Field name="body" label="Reply" maxLength={1000} />,
              { id: l.id },
              null,
              "Message sent",
            )}
          {seller && l.deal && (
            <p className="deal-line">
              <StageMark stage={l.deal.stage} />
              <a
                href={toHash("Pipeline", { deal: l.deal.id })}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  move("Pipeline", { ...noFilter, deal: l.deal.id });
                }}
              >
                Open deal
              </a>
            </p>
          )}
          {l.qualified ? "Qualified" : seller && button("Qualify lead", "qualify", { id: l.id }, "Lead qualified")}
        </section>
      ))}
    </>
  );
}
export function Orders({ me, data, form, move }) {
  const { orders } = data;
  const { buyer } = rolesOf(me);
  return (
    <>
      <p>
        {orders.length} purchase orders on this page · {money(orders.reduce((s, o) => s + o.total, 0))} ordered on this page
      </p>
      {!orders.length && (
        <section className="empty">
          <h2>No purchase orders yet</h2>
          <p>
            {buyer
              ? "Accept a quotation to create a purchase order."
              : "An order appears here when a buyer accepts your quotation."}
          </p>
          <button onClick={() => move("Requests")}>{buyer ? "Compare quotations" : "See open requests"}</button>
        </section>
      )}
      {orders.map((o) => (
        <section key={o.id}>
          PO #{o.id} · {o.title} · {money(o.total)} · {day(o.created)}
          {o.stars && <p>Rating: {o.stars} of 5</p>}
          {buyer &&
            !o.stars &&
            form(
              "rate",
              "Rate supplier",
              <>
                <Field name="stars" label="Stars (1 to 5)" type="number" max={5} />
                <Field name="comment" label="Comment (optional)" maxLength={500} required={false} />
              </>,
              { id: o.id },
              null,
              "Rating saved",
            )}
        </section>
      ))}
    </>
  );
}
export function Campaigns({ me, data, form, button }) {
  const { mine, campaigns } = data;
  const { owner, ads } = rolesOf(me);
  return (
    <>
      <p>Marketplace sponsorship sandbox · No real spend. Reporting counts inquiries submitted through sponsored listings.</p>
      {owner &&
        (mine.some((l) => l.published) ? (
          <section>
            {form(
              "campaign",
              "Request campaign",
              <>
                <Field
                  label="Listing"
                  name="listing"
                  options={mine.filter((l) => l.published).map((l) => ({ label: l.title, value: l.id }))}
                />
                <Field label="Objective" name="objective" />
                <Field label="Audience and region" name="audience" />
                <Field name="budget" type="number" label="Maximum spend (₹)" />
                <Field name="days" label="Days" type="number" max={90} />
              </>,
            )}
          </section>
        ) : (
          <p>Publish a listing first.</p>
        ))}
      {campaigns.map((c) => {
        const step = (status, label) =>
          button(label, "advance", { id: c.id, status }, "Campaign " + status, "Confirm " + status + " status?");
        return (
          <section key={c.id}>
            <small>
              {c.name} · {c.status}
            </small>
            <h2>{c.title}</h2>
            <p>
              {c.objective} · {c.audience} · {money(c.budget)} for {c.days} days
            </p>
            <p>{c.proposal}</p>
            {ads &&
              c.status === "requested" &&
              form("advance", "Send proposal", <Field label="Placement and terms" name="proposal" />, {
                id: c.id,
                status: "proposed",
              })}
            {owner && c.status === "proposed" && step("approved", "Approve budget")}
            {owner && ["requested", "proposed", "approved"].includes(c.status) && step("cancelled", "Cancel campaign")}
            {ads && c.status === "approved" && step("active", "Activate sandbox")}
            {ads &&
              c.status === "active" &&
              form(
                "advance",
                "Complete campaign",
                <Field label="Manual sandbox spend (₹)" name="spend" type="number" min={0} max={c.budget} />,
                { id: c.id, status: "completed" },
              )}
            {["active", "completed"].includes(c.status) && (
              <p>
                {c.leads} leads · {c.qualified} qualified · {money(c.spend)} recorded spend
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}
