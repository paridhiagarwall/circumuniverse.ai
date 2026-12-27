import { Search, ArrowRight, Box, CheckCircle2, FileText, MapPin, Monitor, Settings2 } from "lucide-react";
import { categories as cats, noFilter as empty, rolesOf } from "./common.js";
import { Field, money } from "./ui.jsx";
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
export function Discover({ me, data, filter, page, move, form, button }) {
  const { listings, leads } = data;
  const { buyer, admin } = rolesOf(me);
  const store = listings[0];
  return (
    <>
      {filter.store ? (
        <section>
          <button className="plain" onClick={() => move("Discover")}>
            ← All suppliers
          </button>
          <h1>{store?.name}</h1>
          {store?.bio}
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
              <small>Minimum {l.minimum}</small>
              <hr />
              <button className="link" onClick={() => move("Discover", { ...empty, store: l.org })}>
                {l.name}
                <CheckCircle2 aria-label="Verified" size={16} />
              </button>
              <small>{l.city}</small>
              <small>{l.ratings ? "★ " + l.rating + " from " + l.ratings + " orders" : "No ratings yet"}</small>
              {buyer &&
                (data.saved?.some((s) => s.id === l.org)
                  ? button("Remove saved supplier", "unsave_supplier", { id: l.org }, "Removed")
                  : button("Save supplier", "save_supplier", { id: l.org }, "Supplier saved"))}
              {buyer &&
                (leads.some((d) => d.listing === l.id) ? (
                  <p>Inquiry sent</p>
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
              {admin && button("Hide listing", "moderate", { id: l.id }, "Listing hidden", "Remove from public search?")}
            </section>
          );
        })}
      </div>
      {!listings.length && <p>No matching offerings. Try a different category or city.</p>}
      <div className="bar">
        {filter.page > 0 && <button onClick={() => move(page, { ...filter, page: filter.page - 1 })}>Previous</button>}
        {data.more && <button onClick={() => move(page, { ...filter, page: filter.page + 1 })}>Next</button>}
      </div>
    </>
  );
}
