import { toHash } from "../route.js";
import { categories as cats, noFilter, rolesOf } from "./common.js";
import { OrderList } from "./procurement/OrderList.jsx";
import { Procurement } from "./procurement/Procurement.jsx";
import { SupplierRequests } from "./procurement/SupplierRequest.jsx";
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
                <Field name="bio" label="Business description" defaultValue={me.bio || ""} />,
                { version: me.store_version },
              )}
            </section>
          )}
          {!me.bio && !owner && (
            <section className="empty">
              <h2>The storefront is not published yet</h2>
              <p>The owner of your business must publish the storefront first. After that, you can publish listings here.</p>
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
                {},
                null,
                (saved) => (saved.held ? "Saved. Staff check this product before buyers see it." : "Listing published"),
              )}
            </section>
          )}
          {mine.map((l) => (
            <section key={l.id}>
              {l.title} · {money(l.price)} · {l.published ? "Published" : l.state === "held" ? "Held by staff" : "Hidden"}
              {/* A new version opens a fresh form, so old text is never sent with a new version. */}
              <details key={l.version}>
                <summary>Edit listing</summary>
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
                  { id: l.id, version: l.version },
                  null,
                  "Listing updated",
                )}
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
// The key opens another record when a notice points to one while this page is already open.
export function Requests({ me, api, act, busy, move, data, filter }) {
  const View = rolesOf(me).buyer ? Procurement : SupplierRequests;
  return <View key={filter.request || "all"} api={api} run={act} busy={busy} move={move} data={data} first={filter.request || null} />;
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
          {l.thread && (
            <button onClick={() => move("Inbox", { ...noFilter, thread: l.thread })}>{seller ? "Open conversation or send a quotation" : "Open conversation"}</button>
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
export function Orders({ api, act, busy, move, filter }) {
  return <OrderList key={filter.order || "all"} api={api} run={act} busy={busy} move={move} first={filter.order || null} />;
}
