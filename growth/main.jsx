import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  ArrowUpRight,
  CheckCircle2,
  LogOut,
  MapPin,
  Orbit,
  Box,
  FileText,
  Monitor,
  Settings2,
  ArrowRight,
} from "lucide-react";
import "./style.css";
const money = (n) => "₹" + n.toLocaleString("en-IN");
const cats = ["Physical", "Digital", "SaaS", "Service"];
const icons = {
  Physical: Box,
  Digital: FileText,
  SaaS: Monitor,
  Service: Settings2,
};
const date = (d) =>
  new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const empty = { q: "", category: "", page: 0, store: 0 };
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
      <g
        fill="#efa964"
        stroke="#442d22"
        strokeLinejoin="round"
        strokeWidth="1.6"
      >
        <path fill="#9e522b" d="M120 76L222 34L311 73L209 120Z" />
        <path d="M120 76L86 42L188 4L222 34ZM222 34L249 7L343 45L311 73Z" />
        <path fill="#ce7238" d="M120 76L209 114V215L120 173Z" />
        <path d="M209 114L311 73V171L209 215Z" />
        <path fill="url(#lines)" d="M120 76L209 114V215L120 173Z" />
        <path
          fill="#ffcb8c"
          d="M120 76L209 114L174 151L78 109ZM209 114L311 73L355 102L250 147Z"
        />
        <path fill="#fff4da" d="M140 150L178 168V190L140 172Z" />
        <path d="M145 156l0 14m3-13v14m2-13v14m5-12v14m2-13v14m3-13v14m6-11v14m3-13v14m4-12v14" />
      </g>
      <g stroke="#95cccd" fill="none">
        <path d="M330 170l-10 5m68-31l-48 21M332 156v17M110 180l91 42m-92-49v14m92 29v12" />
      </g>
    </svg>
  );
}
function Field({ label, name, options, type = "text", ...props }) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} {...props}>
          {options.map((o) => (
            <option key={o.value ?? o} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          required
          maxLength={type === "text" ? 300 : undefined}
          min={type === "number" ? 1 : undefined}
          {...props}
        />
      )}
    </label>
  );
}
function App() {
  const [data, set] = useState(null),
    [filter, filterBy] = useState(empty),
    [page, go] = useState("Discover"),
    [msg, tell] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const seq = useRef(0);
  async function api(action, body) {
    const res = await fetch("/v1/" + action, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Workspace": "growth" },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.error);
    return result;
  }
  async function load(f) {
    const ticket = ++seq.current;
    try {
      const d = await api("state?" + new URLSearchParams(f));
      if (ticket === seq.current) set(d);
    } catch {
      fail("Unable to refresh. Check your connection and reload.");
    }
  }
  useEffect(() => {
    load(empty);
  }, []);
  function move(p, f = empty) {
    go(p);
    filterBy(f);
    tell("");
    fail("");
    load(f);
    window.scrollTo(0, 0);
  }
  async function act(action, body, next, message) {
    wait(true);
    fail("");
    tell("");
    try {
      await api(action, body);
      if (next) move(next);
      else await load(filter);
      tell(message || "Saved");
      return true;
    } catch (e) {
      fail(e.message);
      window.scrollTo(0, 0);
      return false;
    } finally {
      wait(false);
    }
  }
  function form(action, label, fields, extra = {}, next, notice) {
    return (
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const body = Object.fromEntries(new FormData(el));
          for (const field of el.elements)
            if (field.name === "listing" || field.type === "number")
              body[field.name] = Number(field.value);
          if (await act(action, { ...body, ...extra }, next, notice))
            el.reset();
        }}
      >
        {fields}
        <button disabled={busy}>{label}</button>
      </form>
    );
  }
  if (!data) return <main>{error || "Opening marketplace…"}</main>;
  const {
    me,
    listings,
    requests,
    quotes,
    leads,
    campaigns,
    orders,
    plans,
    mine,
  } = data;
  const owner = me?.role === "owner",
    buyer = me?.kind === "buyer" && me.status === "verified",
    admin = me?.role === "admin",
    seller = me?.kind === "supplier",
    ads = me?.role === "ads",
    verified = me?.status === "verified";
  const tabs = [
    "Discover",
    ...(buyer || (seller && verified) ? ["Requests", "Leads", "Orders"] : []),
    ...(seller ? ["Storefront"] : []),
    ...(owner ? ["Membership"] : []),
    ...((owner && verified) || ads ? ["Campaigns"] : []),
    ...(admin ? ["Review", "Audit"] : []),
  ];
  const button = (label, action, body, message, confirmText) => (
    <button
      disabled={busy}
      onClick={() => {
        if (!confirmText || window.confirm(confirmText))
          act(action, body, null, message);
      }}
    >
      {label}
    </button>
  );
  const auth = page === "Sign in" || page === "Register";
  const store = listings[0];
  return (
    <>
      <header>
        <div className="top">
          <button className="brand" onClick={() => move("Discover")}>
            <Orbit size={29} />
            CircumUniverse
          </button>
          <nav>
            {tabs.map((t) => (
              <button
                key={t}
                aria-current={t === page ? "page" : undefined}
                onClick={() => move(t)}
              >
                {t}
              </button>
            ))}
          </nav>
          {me ? (
            <div className="account">
              <span>
                {me.name}
                <small>{me.role}</small>
              </span>
              <button
                aria-label="Sign out"
                onClick={() => act("logout", {}, "Discover", "Signed out")}
              >
                <LogOut size={18} />
              </button>
            </div>
          ) : (
            <>
              <button className="plain" onClick={() => move("Sign in")}>
                Sign in
              </button>
              <button onClick={() => move("Register")}>
                Join free <ArrowUpRight size={16} />
              </button>
            </>
          )}
        </div>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        {msg && <p role="status">{msg}</p>}
        {me?.kind === "buyer" && !verified && (
          <p>Business review pending. Buying opens after verification.</p>
        )}
        {page === "Discover" ? (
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
                  <p>
                    Find verified suppliers, compare quotes and place orders.
                  </p>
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
              <h2>
                {filter.store
                  ? "Storefront"
                  : filter.q
                    ? "Results for “" + filter.q + "”"
                    : "Marketplace"}
              </h2>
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
                  onClick={() =>
                    move("Discover", { ...filter, category: c, page: 0 })
                  }
                >
                  {c || "All offerings"}
                </button>
              ))}
              {filter.q && (
                <button onClick={() => move("Discover")}>Clear search ×</button>
              )}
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
                    <h3>{l.title}</h3>
                    <p>{l.details}</p>
                    <strong>{money(l.price)}</strong>
                    <small>Minimum {l.minimum}</small>
                    <hr />
                    <button
                      className="link"
                      onClick={() =>
                        move("Discover", { ...empty, store: l.org })
                      }
                    >
                      {l.name}
                      <CheckCircle2 aria-label="Verified" size={16} />
                    </button>
                    <small>{l.city}</small>
                    {buyer &&
                      (leads.some((d) => d.listing === l.id) ? (
                        <p>Inquiry sent</p>
                      ) : (
                        <details>
                          <summary>
                            {l.category === "SaaS"
                              ? "Request demo"
                              : "Send inquiry"}
                          </summary>
                          {form(
                            "lead",
                            "Send",
                            <Field label="Message" name="note" />,
                            { listing: l.id, campaign: l.campaign },
                            null,
                            "Inquiry sent",
                          )}
                        </details>
                      ))}
                    {admin &&
                      button(
                        "Hide listing",
                        "moderate",
                        { id: l.id },
                        "Listing hidden",
                        "Remove from public search?",
                      )}
                  </section>
                );
              })}
            </div>
            {!listings.length && (
              <p>No matching offerings. Try a different category or city.</p>
            )}
            <div className="bar">
              {filter.page > 0 && (
                <button
                  onClick={() =>
                    move(page, { ...filter, page: filter.page - 1 })
                  }
                >
                  Previous
                </button>
              )}
              {data.more && (
                <button
                  onClick={() =>
                    move(page, { ...filter, page: filter.page + 1 })
                  }
                >
                  Next
                </button>
              )}
            </div>
          </>
        ) : (
          <h1>{page}</h1>
        )}
        {auth && (
          <section className="auth">
            {form(
              page === "Register" ? "register" : "login",
              page,
              <>
                {page === "Register" && (
                  <>
                    <Field
                      name="kind"
                      label="Business type"
                      options={["buyer", "supplier"]}
                    />
                    <Field name="name" label="Organization" maxLength={80} />
                    <Field name="city" label="City" maxLength={60} />
                  </>
                )}
                <Field type="email" label="Business email" name="email" />
                <Field
                  type="password"
                  name="password"
                  label="Password · 12 characters minimum"
                  minLength={12}
                />
              </>,
              {},
              "Discover",
              page === "Register"
                ? "Registered. Your business is pending review."
                : "Signed in",
            )}
          </section>
        )}
        {page === "Storefront" && seller && (
          <>
            {!verified ? (
              <p>Awaiting business review. Return here after approval.</p>
            ) : (
              <>
                {owner && (
                  <section>
                    <h2>{me.name}</h2>
                    {form(
                      "store",
                      "Publish storefront",
                      <Field
                        name="bio"
                        label="Business description"
                        defaultValue={me.bio || ""}
                      />,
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
                        <Field
                          name="details"
                          label="Specifications or licence terms"
                        />
                        <Field
                          name="price"
                          label="Unit price (₹)"
                          type="number"
                        />
                        <Field
                          name="minimum"
                          label="Minimum units"
                          type="number"
                          defaultValue={1}
                        />
                      </>,
                    )}
                  </section>
                )}
                {mine.map((l) => (
                  <section key={l.id}>
                    {l.title} · {money(l.price)} ·{" "}
                    {l.published ? "Published" : "Hidden"}
                  </section>
                ))}
              </>
            )}
          </>
        )}
        {page === "Requests" && me && (
          <>
            {buyer && (
              <section>
                <h2>Request for quotation</h2>
                {form(
                  "rfq",
                  "Post request",
                  <>
                    <Field
                      label="Specifications, delivery city and deadline"
                      name="title"
                    />
                    <Field type="number" label="Quantity" name="qty" />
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
                  <p>{r.qty} units</p>
                  {offers.map((q) => (
                    <article key={q.id}>
                      <hr />
                      <strong>
                        {q.name} · {money(q.total)} total
                      </strong>
                      <p>
                        {q.terms} · Valid until {date(q.expires)}
                      </p>
                      {buyer &&
                        r.status === "open" &&
                        Date.parse(q.expires) > Date.now() &&
                        button(
                          "Accept quote",
                          "accept",
                          { id: q.id },
                          "Purchase order created",
                          "Confirm order for " + money(q.total) + "?",
                        )}
                    </article>
                  ))}
                  {seller &&
                    !offers.length &&
                    r.status === "open" &&
                    form(
                      "quote",
                      "Submit quote",
                      <>
                        <Field
                          name="total"
                          label="Delivered total (₹)"
                          type="number"
                        />
                        <Field name="terms" label="Lead time and terms" />
                        <Field
                          name="days"
                          label="Validity in days"
                          type="number"
                          defaultValue={14}
                          max={90}
                        />
                      </>,
                      { request: r.id },
                    )}
                </section>
              );
            })}
            {!requests.length && <p>No requests yet.</p>}
          </>
        )}
        {page === "Leads" && me && (
          <>
            <p>
              {leads.length} inquiries ·{" "}
              {leads.filter((l) => l.qualified).length} qualified
            </p>
            {leads.map((l) => (
              <section key={l.id}>
                <small>
                  {l.category === "SaaS" ? "Demo" : "Inquiry"} · {l.name}
                </small>
                <h2>{l.title}</h2>
                <p>{l.note}</p>
                <p>{l.email}</p>
                {l.qualified
                  ? "Qualified"
                  : seller &&
                    button(
                      "Qualify lead",
                      "qualify",
                      { id: l.id },
                      "Lead qualified",
                    )}
              </section>
            ))}
          </>
        )}
        {page === "Orders" && me && (
          <>
            <p>
              {orders.length} purchase orders ·{" "}
              {money(orders.reduce((s, o) => s + o.total, 0))} ordered
            </p>
            {orders.map((o) => (
              <section key={o.id}>
                PO #{o.id} · {o.title} · {money(o.total)} · {date(o.created)}
              </section>
            ))}
          </>
        )}
        {page === "Membership" && owner && (
          <>
            <section>
              <h2>{me.plan} plan</h2>
              <p>
                {mine.filter((l) => l.published).length} of {plans[me.plan][1]}{" "}
                listings · Simulated payments only. Paid access lasts one month.
                Plan changes take effect immediately. Downgrades keep the oldest
                listings within the limit.
              </p>
              <div className="chips">
                {Object.entries(plans).map(
                  ([plan, [amount, count]]) =>
                    plan !== me.plan && (
                      <React.Fragment key={plan}>
                        {button(
                          plan === "Free"
                            ? "Cancel subscription"
                            : plan +
                                " · " +
                                money(amount) +
                                "/mo · " +
                                count +
                                " listings",
                          "billing",
                          {
                            plan,
                            revision: me.revision,
                            outcome: amount ? "paid" : "cancelled",
                          },
                          "Sandbox plan updated",
                          "Confirm simulated plan change to " + plan + "?",
                        )}
                      </React.Fragment>
                    ),
                )}
              </div>
            </section>
            {data.payments.map((p) => (
              <section key={p.id}>
                Sandbox #{p.id} · {p.plan} · {money(p.amount)} · {p.outcome}
              </section>
            ))}
          </>
        )}
        {page === "Campaigns" && me && (
          <>
            <p>
              Marketplace sponsorship sandbox · No real spend. Reporting counts
              inquiries submitted through sponsored listings.
            </p>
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
                        options={mine
                          .filter((l) => l.published)
                          .map((l) => ({ label: l.title, value: l.id }))}
                      />
                      <Field label="Objective" name="objective" />
                      <Field label="Audience and region" name="audience" />
                      <Field
                        name="budget"
                        type="number"
                        label="Maximum spend (₹)"
                      />
                      <Field name="days" label="Days" type="number" max={90} />
                    </>,
                  )}
                </section>
              ) : (
                <p>Publish a listing first.</p>
              ))}
            {campaigns.map((c) => {
              const step = (status, label) =>
                button(
                  label,
                  "advance",
                  { id: c.id, status },
                  "Campaign " + status,
                  "Confirm " + status + " status?",
                );
              return (
                <section key={c.id}>
                  <small>
                    {c.name} · {c.status}
                  </small>
                  <h2>{c.title}</h2>
                  <p>
                    {c.objective} · {c.audience} · {money(c.budget)} for{" "}
                    {c.days} days
                  </p>
                  <p>{c.proposal}</p>
                  {ads &&
                    c.status === "requested" &&
                    form(
                      "advance",
                      "Send proposal",
                      <Field label="Placement and terms" name="proposal" />,
                      { id: c.id, status: "proposed" },
                    )}
                  {owner &&
                    c.status === "proposed" &&
                    step("approved", "Approve budget")}
                  {owner &&
                    ["requested", "proposed", "approved"].includes(c.status) &&
                    step("cancelled", "Cancel campaign")}
                  {ads &&
                    c.status === "approved" &&
                    step("active", "Activate sandbox")}
                  {ads &&
                    c.status === "active" &&
                    form(
                      "advance",
                      "Complete campaign",
                      <Field
                        label="Manual sandbox spend (₹)"
                        name="spend"
                        type="number"
                        min={0}
                        max={c.budget}
                      />,
                      { id: c.id, status: "completed" },
                    )}
                  {["active", "completed"].includes(c.status) && (
                    <p>
                      {c.leads} leads · {c.qualified} qualified ·{" "}
                      {money(c.spend)} recorded spend
                    </p>
                  )}
                </section>
              );
            })}
          </>
        )}
        {page === "Review" &&
          admin &&
          data.organizations.map((o) => (
            <section key={o.id}>
              <h3>{o.name}</h3>
              <p>
                {o.city} · {o.kind} · {o.plan} · {o.status}
              </p>
              {o.status === "pending" &&
                button(
                  "Verify business",
                  "verify",
                  { id: o.id },
                  "Business verified",
                )}
            </section>
          ))}
        {page === "Audit" &&
          admin &&
          data.events.map((e) => (
            <p key={e.id}>
              {date(e.created)} · Member {e.actor} · Organization {e.org} ·{" "}
              {e.action} #{e.target}
            </p>
          ))}
        <footer>Local sandbox · Synthetic data · INR</footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
