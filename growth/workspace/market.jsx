import { useCallback, useEffect, useRef, useState } from "react";
import { Search, ArrowRight, Box, CheckCircle2, FileText, MapPin, Monitor, Settings2 } from "lucide-react";
import { categories as cats, noFilter as empty, rolesOf } from "./common.js";
import { Field, money } from "./ui.jsx";
const stockNames = { in_stock: "In stock", made_to_order: "Made to order", out_of_stock: "Out of stock" };
const stockChoices = [{ value: "", label: "Any" }, ...Object.entries(stockNames).map(([value, label]) => ({ value, label }))];
const ratingChoices = [
  { value: "", label: "Any" },
  { value: 3, label: "3 or more" },
  { value: 4, label: "4 or more" },
  { value: 5, label: "5" },
];
const sortChoices = [
  { value: "", label: "Relevance" },
  { value: "price", label: "Lowest price" },
  { value: "newest", label: "Newest" },
];
const icons = {
  Physical: Box,
  Digital: FileText,
  SaaS: Monitor,
  Service: Settings2,
};
function Drawing() {
  return (
    <svg className="drawing" viewBox="0 0 430 230" aria-hidden="true">
      <defs>
        <pattern id="lines" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5L5 0" stroke="#a85a27" strokeWidth="1.5" />
        </pattern>
      </defs>
      <g stroke="#86aeb7" fill="none" strokeDasharray="4 6">
        <path d="M17 113L267 222M84 224L417 75M20 75L320 211M46 165L403 5M121 22V196M312 29V184" />
      </g>
      <g fill="#efa964" stroke="#442d22" strokeLinejoin="round" strokeWidth="1.6">
        <path fill="#9e522b" d="M120 76L222 34L311 73L209 120Z" />
        <path d="M120 76L86 42L188 4L222 34ZM222 34L249 7L343 45L311 73Z" />
        <path fill="#ce7238" d="M120 76L209 114V215L120 173Z" />
        <path d="M209 114L311 73V171L209 215Z" />
        <path fill="url(#lines)" d="M120 76L209 114V215L120 173Z" />
        <path fill="#ffcb8c" d="M120 76L209 114L174 151L78 109ZM209 114L311 73L355 102L250 147Z" />
        <path fill="#fff4da" d="M140 150L178 168V190L140 172Z" />
        <path d="M145 156l0 14m3-13v14m2-13v14m5-12v14m2-13v14m3-13v14m6-11v14m3-13v14m4-12v14" />
      </g>
      <g stroke="#95cccd" fill="none">
        <path d="M330 170l-10 5m68-31l-48 21M332 156v17M110 180l91 42m-92-49v14m92 29v12" />
      </g>
    </svg>
  );
}
const extra = { city: "", maxPrice: 0, maxMinimum: 0, stock: "", rating: 0, sort: "" };
function Filters({ filter, move }) {
  const used = Object.keys(extra).filter((name) => filter[name]);
  const key = used.map((name) => filter[name]).join("|");
  return (
    <details className="filters" open={used.length > 0}>
      <summary>{used.length ? "Filters and order (" + used.length + " set)" : "Filters and order"}</summary>
      <form
        key={key}
        className="fields"
        onSubmit={(e) => {
          e.preventDefault();
          const chosen = Object.fromEntries([...new FormData(e.currentTarget)].map(([name, value]) => [name, value.trim()]));
          move("Discover", { ...filter, ...chosen, page: 0 });
        }}
      >
        <Field name="city" label="Supplier city" maxLength={60} required={false} defaultValue={filter.city || ""} />
        <Field
          name="maxPrice"
          label="Highest unit price (₹)"
          type="number"
          max={999999999}
          required={false}
          defaultValue={filter.maxPrice || ""}
        />
        <Field
          name="maxMinimum"
          label="Highest minimum order"
          type="number"
          max={999999999}
          required={false}
          defaultValue={filter.maxMinimum || ""}
        />
        <Field name="stock" label="Stock" defaultValue={filter.stock || ""} options={stockChoices} />
        <Field name="rating" label="Verified rating" defaultValue={filter.rating || ""} options={ratingChoices} />
        <Field name="sort" label="Sort by" defaultValue={filter.sort || ""} options={sortChoices} />
        <button>Apply filters</button>
        {used.length > 0 && (
          <button type="button" className="plain" onClick={() => move("Discover", { ...filter, ...extra, page: 0 })}>
            Clear filters
          </button>
        )}
      </form>
    </details>
  );
}
// Buyers only. The list stays unknown until the server answers, and then the buttons appear.
function useSavedProducts(api, buyer) {
  const [ids, setIds] = useState(null);
  const call = useRef(api);
  const reload = useCallback(
    () =>
      call.current("saved_products", {}).then(
        (d) => setIds(d.products.map((p) => p.id)),
        () => setIds(null),
      ),
    [],
  );
  useEffect(() => {
    if (buyer) reload();
  }, [buyer, reload]);
  return [ids, reload];
}
// The full record loads when the person opens it. Buyers find it again under Recently viewed.
function ProductDetails({ id, title, api, buyer, track }) {
  const [product, show] = useState(null),
    [error, fail] = useState(""),
    [loading, wait] = useState(false);
  async function open(e) {
    if (!e.currentTarget.open || product || loading) return;
    wait(true);
    fail("");
    try {
      show((await api("catalog_product", { id })).product);
      track("product_viewed", { id });
      if (buyer) api("viewed_product", { id }).catch(() => {});
    } catch (problem) {
      fail(problem.message);
    } finally {
      wait(false);
    }
  }
  const count = (n) => n.toLocaleString("en-IN");
  const facts = product && [
    ["SKU", product.sku],
    ["Lead time", product.lead_days === null ? null : product.lead_days + (product.lead_days === 1 ? " day" : " days")],
    ["Demo", product.demo ? "Offered" : null],
    ...product.attributes.map((a) => [a.name, a.value]),
    ...product.tiers.map((t) => [count(t.minimum) + " or more", money(t.price) + " each"]),
    ...product.variants.map((v) => [v.label + " (" + v.sku + ")", v.price ? money(v.price) : "Same price"]),
  ].filter(([, value]) => value);
  return (
    <details onToggle={open}>
      <summary aria-label={"Details of " + title}>Details</summary>
      {error && <p role="alert">{error}</p>}
      {loading && <p>Loading…</p>}
      {facts &&
        (facts.length ? (
          <dl className="product-facts">
            {facts.map(([name, value], i) => (
              <div key={i}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>The supplier gives no more details. Ask in your inquiry.</p>
        ))}
    </details>
  );
}
export function Discover({ me, api, act, busy, data, filter, page, move, form, button, comeBack, track }) {
  const { listings, store } = data;
  const { buyer, admin } = rolesOf(me);
  const [savedIds, reloadSaved] = useSavedProducts(api, buyer);
  return (
    <>
      {filter.store ? (
        <section>
          <button className="plain" onClick={() => move("Discover")}>
            ← All suppliers
          </button>
          <h1>{store ? store.name : "Supplier not available"}</h1>
          {store ? (
            <>
              <p>{store.city}. Verified business.</p>
              <p>{store.bio || "This supplier has not written a description yet."}</p>
            </>
          ) : (
            <p>This storefront is closed, or the link is wrong.</p>
          )}
        </section>
      ) : (
        <section className="hero">
          <Drawing />
          <article>
            <small>
              <MapPin size={15} /> India · Industrial sourcing
            </small>
            <h1>Source for your factory.</h1>
            <p>Find verified suppliers, compare quotes and place orders.</p>
            <form
              className="search"
              onSubmit={(e) => {
                e.preventDefault();
                move("Discover", {
                  ...filter,
                  q: e.target.query.value,
                  page: 0,
                });
              }}
            >
              <Search size={21} />
              <input
                aria-label="Search marketplace"
                name="query"
                placeholder="Search products, suppliers or cities"
                defaultValue={filter.q}
                key={filter.q}
              />
              <button>Search</button>
            </form>
          </article>
        </section>
      )}
      <div className="bar">
        <h2>{filter.store ? "Storefront" : filter.q ? "Results for “" + filter.q + "”" : "Marketplace"}</h2>
        {buyer && (
          <button onClick={() => move("Requests")}>
            Post an RFQ <ArrowRight size={16} />
          </button>
        )}
      </div>
      <div className="chips">
        {["", ...cats].map((c) => (
          <button
            key={c}
            aria-pressed={c === filter.category}
            onClick={() => move("Discover", { ...filter, category: c, page: 0 })}
          >
            {c || "All offerings"}
          </button>
        ))}
        {filter.q && <button onClick={() => move("Discover")}>Clear search ×</button>}
      </div>
      <Filters filter={filter} move={move} />
      <div className="grid">
        {listings.map((l) => {
          const Icon = icons[l.category];
          return (
            <section key={l.id} className="offer">
              <div className="line">
                <span className={"icon " + l.category}>
                  <Icon />
                </span>
                <small>
                  {l.sponsored ? "Sponsored · " : ""}
                  {l.category}
                </small>
              </div>
              {l.image && <img className="photo" src={"/images/" + l.id + "?v=" + l.image} alt={l.title} />}
              <h3>{l.title}</h3>
              <p>{l.details}</p>
              <strong>{money(l.price)}</strong>
              <small>
                Minimum {l.minimum}
                {l.stock ? ", " + stockNames[l.stock].toLowerCase() : ""}
              </small>
              <ProductDetails id={l.id} title={l.title} api={api} buyer={buyer} track={track} />
              <hr />
              <button className="link" onClick={() => move("Discover", { ...empty, store: l.org })}>
                {l.name}
                <CheckCircle2 aria-label="Verified" size={16} />
              </button>
              <small>{l.city}</small>
              <small>{l.ratings ? "★ " + l.rating + " from " + l.ratings + " orders" : "No ratings yet"}</small>
              {buyer && (
                <div className="row">
                  {savedIds && (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        const saved = savedIds.includes(l.id);
                        if (
                          await act(
                            saved ? "unsave_product" : "save_product",
                            { id: l.id },
                            null,
                            saved ? "Product removed from saved" : "Product saved",
                          )
                        )
                          reloadSaved();
                      }}
                    >
                      {savedIds.includes(l.id) ? "Remove saved product" : "Save product"}
                    </button>
                  )}
                  {data.saved?.some((s) => s.id === l.org)
                    ? button("Remove saved supplier", "unsave_supplier", { id: l.org }, "Removed")
                    : button("Save supplier", "save_supplier", { id: l.org }, "Supplier saved")}
                </div>
              )}
              {buyer &&
                (l.asked ? (
                  <p>
                    Inquiry sent. <button className="link" onClick={() => move("Inbox")}>Open your inbox</button>
                  </p>
                ) : (
                  <details>
                    <summary>{l.category === "SaaS" ? "Request demo" : "Send inquiry"}</summary>
                    {form(
                      "lead",
                      "Send",
                      <>
                        <Field label="Message" name="note" />
                        <label className="consent">
                          <input name="consent" type="checkbox" required />
                          Share my business email with this supplier for this inquiry
                        </label>
                      </>,
                      { listing: l.id, campaign: l.campaign },
                      null,
                      "Inquiry sent",
                    )}
                  </details>
                ))}
              {admin && (
                <details>
                  <summary>Hide this listing</summary>
                  {form("moderate", "Hide listing", <Field name="reason" label="Reason for the supplier" />, { id: l.id }, null, "Listing hidden")}
                </details>
              )}
              {!me && (
                <button
                  onClick={() => {
                    move("Register");
                    comeBack({ page: "Discover", filter: { ...empty, store: l.org } });
                  }}
                >
                  Join to send an inquiry
                </button>
              )}
            </section>
          );
        })}
      </div>
      {!listings.length &&
        (store && !filter.q && !filter.category && !Object.keys(extra).some((name) => filter[name]) ? (
          <p>{store.name} has no offers in the marketplace now.</p>
        ) : (
          (store || !filter.store) && <p>No matching offerings. Try a different category or city, or clear the filters.</p>
        ))}
      <div className="bar">
        {filter.page > 0 && <button onClick={() => move(page, { ...filter, page: filter.page - 1 })}>Previous</button>}
        {data.more && <button onClick={() => move(page, { ...filter, page: filter.page + 1 })}>Next</button>}
      </div>
    </>
  );
}
