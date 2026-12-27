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
import { fromHash, pagesFor, toHash } from "./route.js";
import { registry } from "./workspace/registry.js";
import { pages as crmPages } from "./workspace/crm.jsx";
import { pages as catalogPages } from "./workspace/catalog.jsx";
import { pages as consolePages } from "./workspace/console.jsx";
import { pages as engagePages } from "./workspace/engage.jsx";
const featurePages = { ...crmPages, ...catalogPages, ...consolePages, ...engagePages };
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
    [filter, filterBy] = useState(() => fromHash(location.hash).filter),
    [page, go] = useState(() => fromHash(location.hash).page),
    [msg, tell] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [security, setSecurity] = useState(null);
  const securityEpoch = useRef(0);
  const seq = useRef(0);
  const pending = useRef(new Map());
  const [network, setNetwork] = useState(false);
  async function api(action, body) {
    const retryable =
      body &&
      [
        "provider_checkout",
        "provider_review_request",
        "provider_review_decide",
        "rfq",
        "quote",
        "lead",
        "accept",
        "advance",
        "list",
        "edit_listing",
        "remove_listing",
        "message",
        "revise_quote",
        "campaign",
        "store",
      ].includes(action);
    const fingerprint =
      retryable && JSON.stringify([data?.me?.id, action, body]);
    if (retryable && !pending.current.has(fingerprint))
      pending.current.set(fingerprint, crypto.randomUUID());
    const res = await fetch("/v1/" + action, {
      method: body ? "POST" : "GET",
      headers: {
        ...(retryable
          ? { "Idempotency-Key": pending.current.get(fingerprint) }
          : {}),
        "Content-Type": "application/json",
        "X-Workspace": "growth",
      },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    if (retryable && res.status < 500 &&
        !(["provider_checkout", "provider_review_request", "provider_review_decide"].includes(action) && [408, 429].includes(res.status)))
      pending.current.delete(fingerprint);
    if (
      res.status === 401 &&
      data?.me &&
      (!action.startsWith("mfa_") || action === "mfa_status")
    ) {
      set(null);
      move("Sign in");
    }
    if (!res.ok) throw Error(result.error);
    return result;
  }
  async function load(f, requestedPage = page) {
    const ticket = ++seq.current;
    try {
      const d = await api("state?" + new URLSearchParams(f));
      if (ticket === seq.current) {
        set(d);
        setNetwork(false);
        if (!pagesFor(d.me).includes(requestedPage)) {
          ++securityEpoch.current;
          history.replaceState(null, "", toHash("Discover", f));
          go("Discover");
          fail("");
        }
      }
    } catch {
      if (ticket === seq.current) setNetwork(true);
    }
  }
  const onRoute = useRef();
  useEffect(() => {
    onRoute.current = show;
  });
  useEffect(() => {
    const open = () => {
      const route = fromHash(location.hash);
      onRoute.current(route.page, route.filter);
    };
    open();
    window.addEventListener("popstate", open);
    return () => window.removeEventListener("popstate", open);
  }, []);
  function move(p, f = empty) {
    const hash = toHash(p, f);
    if (hash !== (location.hash || "#/discover"))
      history.pushState(null, "", hash);
    show(p, f);
  }
  function show(p, f) {
    const epoch = ++securityEpoch.current;
    setSecurity(null);
    if (p === "Account security") {
      api("mfa_status", {})
        .then((status) => {
          if (epoch === securityEpoch.current) setSecurity(status);
        })
        .catch((e) => {
          if (epoch === securityEpoch.current) fail(e.message);
        });
    }
    go(p);
    filterBy(f);
    tell("");
    fail("");
    load(f, p);
    window.scrollTo(0, 0);
  }
  async function act(action, body, next, message) {
    wait(true);
    fail("");
    tell("");
    try {
      await api(action, body);
      if (action === "logout") {
        pending.current.clear();
        set(null);
      }
      if (next) move(next);
      else await load(filter);
      tell(message || "Saved");
      return true;
    } catch (e) {
      fail(
        e instanceof TypeError
          ? "Connection interrupted. Retry the same form to check your submission."
          : e.message,
      );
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
            if (field.type === "checkbox") body[field.name] = field.checked;
            else if (field.name === "listing" || field.type === "number")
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
  const retry = (
    <div role="alert">
      Could not refresh. Check your connection.
      <button onClick={() => load(filter)}>Retry</button>
    </div>
  );
  if (!data) return <main>{network ? retry : "Opening marketplace…"}</main>;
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
  const checkout = data.checkout;
  const providerMode = ["provider_fixture", "razorpay_test"].includes(checkout?.mode);
  const intents = [...(checkout?.intents || [])]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .slice(0, 25);
  const settlements = checkout?.settlements || [];
  const reviewRequests = (checkout?.requests || []).slice(0, 25);
  const billingLabels = {
    active: "Active", pending: "Payment pending", halted: "Payment needs attention",
    created: "Awaiting payment", authenticated: "Payment method confirmed",
    cancelled: "Cancelled", completed: "Completed", expired: "Expired",
    paused: "Paused", needs_review: "Needs review",
    none: "No subscription", no_subscription: "No subscription",
  };
  const billingStatus = checkout?.billing_status
    ? billingLabels[checkout.billing_status] || "Status unavailable"
    : "No subscription";
  const reviewNotice = "Requests and reviews alone do NOT stop renewals, issue refunds or change paid access. Cancellation and refund execution is disabled.";
  function reviewHistory() {
    return <section aria-label="Billing review requests">
      <h2>{admin ? "Pending billing reviews · oldest 25" : "Billing review requests · pending first"}</h2>
      <p>{reviewNotice}</p>
      {!reviewRequests.length && <p>No billing review requests.</p>}
      {reviewRequests.map((request) => <article key={request.id} data-testid="billing-review-request" data-review-id={request.id}>
        <h3>{request.kind === "refund" ? "Refund review" : "Cancellation review"} · {request.state === "reviewed" ? "Reviewed" : "Pending"}</h3>
        <p>Reason: {request.reason}</p>
        <p>Note: {request.review_note || "Awaiting review"}</p>
        <p>Requested: {date(request.created)}{request.reviewed ? " · Reviewed: " + date(request.reviewed) : ""}</p>
        {admin && request.state === "pending" && form(
          "provider_review_decide", "Record review only",
          <Field name="note" label="Review note" maxLength={300} />,
          { id: request.id }, null, "Review recorded only; no financial change executed",
        )}
      </article>)}
    </section>;
  }
  const activeIntent = intents.some((i) =>
    ["pending", "queued", "working", "ready", "uncertain"].includes(i.state));
  const inGrace = Date.parse(me?.ends) <= Date.now() && Date.parse(me?.grace_until) > Date.now();
  const activePlan = me?.plan !== "Free" && Date.parse(me?.ends) > Date.now();
  function checkoutLink(intent) {
    if (activePlan || checkout?.mode !== "razorpay_test" || intent.state !== "ready") return null;
    try {
      const url = new URL(intent.url);
      return url.protocol === "https:" && url.hostname === "rzp.io" &&
        !url.port && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }
  const tabs = me ? pagesFor(me) : ["Discover"];
  async function download() {
    fail("");
    try {
      const data = await api("export", {});
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "circumuniverse-data.json";
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      fail(e.message);
    }
  }
  function upload(id, input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > 300000) return fail("Use an image up to 300 KB");
    const reader = new FileReader();
    reader.onload = () =>
      act(
        "listing_image",
        { id, mime: file.type, data: reader.result.split(",")[1] },
        null,
        "Image saved",
      );
    reader.readAsDataURL(file);
  }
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
  const feedNames = {
    Team: ["invitations"],
    Notifications: ["notifications"],
    Storefront: ["mine"],
    Requests: ["requests", "quotes"],
    Leads: ["leads"],
    Orders: ["orders"],
    Membership: ["mine", "payments"],
    Campaigns: ["mine", "campaigns"],
    Review: ["organizations"],
    Audit: ["events"],
  };
  function feedNavigation(name) {
    const meta = data.feeds?.[name];
    if (!meta) return null;
    return (
      <section key={name} aria-label={name + " pagination"}>
        <p>
          {name}: {data[name]?.length || 0} shown on this page · Partial totals
          only.
        </p>
        <button
          disabled={busy || !filter[name + "Cursor"]}
          onClick={() => move(page, { ...filter, [name + "Cursor"]: "" })}
        >
          First {name}
        </button>
        <button
          disabled={busy || !meta.more}
          onClick={() =>
            move(page, { ...filter, [name + "Cursor"]: meta.next })
          }
        >
          Next {name}
        </button>
      </section>
    );
  }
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
          <a className="site-link" href="/">
            About
          </a>
          <nav>
            {tabs.map((t) => (
              <button
                key={t}
                aria-current={t === page ? "page" : undefined}
                onClick={() => move(t)}
              >
                {t}
                {t === "Notifications" && data.unread ? " (" + data.unread + ")" : ""}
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
                disabled={busy}
                onClick={() => {
                  ++securityEpoch.current;
                  setSecurity(null);
                  act("logout", {}, "Discover", "Signed out");
                }}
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
        {network && retry}
        {error && <p role="alert">{error}</p>}
        {msg && <p role="status">{msg}</p>}
        {me?.kind === "buyer" && me.status === "pending" && (
          <p>Business review pending. Buying opens after verification.</p>
        )}
        {me && data.review && !data.review.confirmed && (
          <section>
            <h2>Confirm your business email</h2>
            <p>Use the confirmation token from the private sandbox mailbox.</p>
            {form(
              "confirm",
              "Confirm email",
              <Field label="Confirmation token" name="token" />,
              {},
              null,
              "Email confirmed",
            )}
            {button(
              "Send another token",
              "resend",
              {},
              "Check the sandbox mailbox",
            )}
          </section>
        )}
        {page === "Account security" && me && (
          <section>
            {!security ? (
              <p>Loading account security…</p>
            ) : security.recoveryCodes ? (
              <>
                <h2>Save your recovery codes</h2>
                <p>
                  MFA is enabled and all sessions have been revoked. Save these
                  codes in a secure password manager or print and store them
                  safely. Each code works once. These codes are shown only once;
                  leaving this screen clears them.
                </p>
                <ul aria-label="Recovery codes">
                  {security.recoveryCodes.map((value) => (
                    <li key={value}>
                      <code>{value}</code>
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => {
                    set(null);
                    move("Sign in");
                  }}
                >
                  Done, I saved my codes
                </button>
              </>
            ) : (
              <>
                <p>
                  MFA: {security.enabled ? "Enabled" : "Not enabled"}
                  {security.required
                    ? " · Required for your role"
                    : " · Optional for your role"}
                </p>
                {security.required && (
                  <p>Your role requires MFA. Disabling is unavailable.</p>
                )}
                {security.pending && !security.secret && (
                  <p>
                    A setup is pending. Start again to get a new secret; the
                    previous setup will be replaced.
                  </p>
                )}
                {security.secret && (
                  <>
                    <h2>Add your authenticator</h2>
                    <p>
                      Enter this setup secret in your authenticator, or copy the
                      URI into it. Keep both private. Setup expires after 10
                      minutes. Enter a code from the new factor below.
                    </p>
                    <p>
                      Setup secret:{" "}
                      <code data-testid="mfa-secret">{security.secret}</code>
                    </p>
                    <p>
                      Authenticator URI: <code>{security.uri}</code>
                    </p>
                  </>
                )}
                <form
                  className="fields"
                  key={security.secret || String(security.enabled)}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const body = Object.fromEntries(new FormData(el));
                    const action = security.secret
                      ? "mfa_enable"
                      : e.nativeEvent.submitter?.value === "replace"
                        ? "mfa_start"
                        : security.enabled
                          ? "mfa_disable"
                          : "mfa_start";
                    const epoch = securityEpoch.current;
                    wait(true);
                    fail("");
                    tell("");
                    try {
                      const result = await api(action, body);
                      if (epoch !== securityEpoch.current) return;
                      el.reset();
                      if (action === "mfa_enable") {
                        ++seq.current;
                        setSecurity({ recoveryCodes: result.recoveryCodes });
                      } else if (action === "mfa_disable") {
                        set(null);
                        move("Sign in");
                        tell(
                          "MFA disabled. All sessions revoked. Sign in again.",
                        );
                      } else
                        setSecurity({ ...security, ...result, pending: true });
                    } catch (e) {
                      if (epoch === securityEpoch.current)
                        fail(
                          e instanceof TypeError
                            ? "Connection interrupted. Check status before trying again if enrollment may have completed."
                            : e.message,
                        );
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  {
                    <>
                      <Field
                        type="password"
                        name="password"
                        label="Current password"
                        autoComplete="current-password"
                      />
                      <Field
                        name="otp"
                        label={
                          security.secret
                            ? "New authenticator code"
                            : "Current authenticator code"
                        }
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        maxLength={6}
                        required={!!security.secret}
                      />
                      {!security.secret && (
                        <Field
                          name="recoveryCode"
                          label="Recovery code · alternative to current authenticator code"
                          autoComplete="off"
                          required={false}
                        />
                      )}
                      {security.secret ? (
                        <button disabled={busy}>Enable MFA</button>
                      ) : security.enabled ? (
                        <>
                          <button value="replace" disabled={busy}>
                            Replace authenticator
                          </button>
                          {!security.required && (
                            <button disabled={busy}>Disable MFA</button>
                          )}
                        </>
                      ) : (
                        <button disabled={busy}>Start MFA setup</button>
                      )}
                    </>
                  }
                </form>
              </>
            )}
          </section>
        )}
        {page === "Team" && owner && verified && (
          <>
            <section>
              <h2>Invite a sales manager</h2>
              <p>
                Sales staff can publish offers, qualify leads and submit quotes.
                Invitations expire in 24 hours.
              </p>
              {form(
                "invite",
                "Invite sales manager",
                <Field name="email" type="email" label="Staff email" />,
                {},
                null,
                "Invitation saved in the private sandbox mailbox",
              )}
            </section>
            {data.invitations.map((i) => (
              <section key={i.id}>
                <h3>{i.email}</h3>
                <p>
                  {i.revoked
                    ? "Revoked"
                    : i.accepted
                      ? "Active"
                      : Date.parse(i.expires) < Date.now()
                        ? "Expired"
                        : "Invited"}
                </p>
                {!i.revoked &&
                  button(
                    "Revoke access",
                    "revoke",
                    { id: i.id },
                    "Access revoked",
                    "Revoke this invitation and end staff sessions?",
                  )}
              </section>
            ))}
          </>
        )}
        {page === "Join team" && (
          <section className="auth">
            {form(
              "join",
              "Accept invitation",
              <>
                <Field name="email" type="email" label="Invited email" />
                <Field name="token" label="Invitation token" />
                <Field
                  name="password"
                  type="password"
                  label="New password · 12 characters minimum"
                  minLength={12}
                />
              </>,
              {},
              "Sign in",
              "Invitation accepted. Sign in with your new password.",
            )}
          </section>
        )}
        {me?.status === "rejected" && (
          <section>
            <h2>Registration needs an update</h2>
            <p>{data.review?.reason}</p>
            {form(
              "resubmit",
              "Submit for review",
              <Field
                label="Updated business registry reference"
                name="evidence"
                maxLength={160}
              />,
            )}
          </section>
        )}
        {page === "Recover" && (
          <section className="auth">
            <p>
              Use your registered address. This sandbox writes a private reset
              message to its local mailbox.
            </p>
            {form(
              "recover",
              "Request reset",
              <Field name="email" type="email" label="Business email" />,
              {},
              "Reset password",
              "If the account exists, a reset message is available for 15 minutes.",
            )}
            <button className="plain" onClick={() => move("Reset password")}>
              I have a reset token
            </button>
          </section>
        )}
        {page === "Reset password" && (
          <section className="auth">
            {form(
              "reset",
              "Set new password",
              <>
                <Field name="token" label="Reset token" autoComplete="off" />
                <Field
                  type="password"
                  label="New password · 12 characters minimum"
                  minLength={12}
                  name="password"
                  autoComplete="new-password"
                />
              </>,
              {},
              "Sign in",
              "Password changed. Sign in again.",
            )}
          </section>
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
                    {l.image && (
                      <img
                        className="photo"
                        src={"/images/" + l.id + "?v=" + l.image}
                        alt={l.title}
                      />
                    )}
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
                    <small>
                      {l.ratings ? "★ " + l.rating + " from " + l.ratings + " orders" : "No ratings yet"}
                    </small>
                    {buyer &&
                      (data.saved?.some((s) => s.id === l.org)
                        ? button("Remove saved supplier", "unsave_supplier", { id: l.org }, "Removed")
                        : button("Save supplier", "save_supplier", { id: l.org }, "Supplier saved"))}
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
                            <>
                              <Field label="Message" name="note" />
                              <label className="consent">
                                <input
                                  name="consent"
                                  type="checkbox"
                                  required
                                />
                                Share my business email with this supplier for
                                this inquiry
                              </label>
                            </>,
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
                    <Field
                      name="evidence"
                      label="Business registry reference (synthetic only)"
                      maxLength={160}
                    />
                  </>
                )}
                <Field type="email" label="Business email" name="email" />
                <Field
                  type="password"
                  name="password"
                  autoComplete={
                    page === "Register" ? "new-password" : "current-password"
                  }
                  label="Password · 12 characters minimum"
                  minLength={12}
                />
                {page === "Sign in" && (
                  <>
                    <Field
                      name="otp"
                      label="Authenticator code · required when MFA is enabled unless using a recovery code"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      maxLength={6}
                      required={false}
                    />
                    <Field
                      name="recoveryCode"
                      label="Recovery code · use instead of authenticator code"
                      autoComplete="off"
                      required={false}
                    />
                  </>
                )}
              </>,
              {},
              "Discover",
              page === "Register"
                ? "Registered. Your business is pending review."
                : "Signed in",
            )}
            {page === "Sign in" && (
              <button className="plain" onClick={() => move("Join team")}>
                Join team
              </button>
            )}
            {page === "Sign in" && (
              <button className="plain" onClick={() => move("Recover")}>
                Forgot password?
              </button>
            )}
          </section>
        )}
        {page === "Dashboard" && me && (
          <button disabled={busy} onClick={download}>
            Download my organization's data
          </button>
        )}
        {page === "Dashboard" && me && buyer && data.saved?.length > 0 && (
          <section aria-label="Saved suppliers">
            <h2>Saved suppliers</h2>
            {data.saved.map((s) => (
              <p key={s.id}>
                <button className="link" onClick={() => move("Discover", { ...empty, store: s.id })}>
                  {s.name}
                </button>{" "}
                · {s.city}
              </p>
            ))}
          </section>
        )}
        {page === "Dashboard" && me && (
          <section aria-label="Dashboard">
            <p>All-time totals from your organization's records.</p>
            <dl className="stats">
              {Object.entries(data.summary || {}).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{label === "Order value" ? money(Number(value)) : value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {page === "Notifications" && me && (
          <section aria-label="Notifications">
            <p>Shared by your organization.</p>
            {!data.notifications?.length && <p>No notifications yet.</p>}
            {data.unread > 0 &&
              data.notifications?.length > 0 &&
              button(
                "Mark all read",
                "read_notifications",
                { id: Math.max(...data.notifications.map((n) => n.id)) },
                "Marked as read",
              )}
            {data.notifications?.map((n) => (
              <article key={n.id} data-testid="notification">
                <h3>
                  {{
                    inquiry: "New inquiry",
                    quote: "New quotation",
                    order: "Quotation accepted",
                    message: "New message",
                  }[n.kind]}
                  {n.read ? "" : " · Unread"}
                </h3>
                <p>
                  {n.subject} · {date(n.created)}
                </p>
                <button
                  onClick={() =>
                    move({ inquiry: "Leads", quote: "Requests", order: "Orders", message: "Leads" }[n.kind])
                  }
                >
                  Open
                </button>
              </article>
            ))}
          </section>
        )}
        {page === "Storefront" && seller && (
          <>
            {!verified ? (
              <p>Your storefront opens after business approval.</p>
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
                        key={me.store_version}
                      />,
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
                    <details>
                      <summary>Edit listing</summary>
                      <div
                        key={JSON.stringify([
                          l.title,
                          l.category,
                          l.details,
                          l.price,
                          l.minimum,
                        ])}
                      >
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
                    <Field
                      type="number"
                      label="Open for days"
                      name="days"
                      defaultValue={30}
                      max={90}
                    />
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
                    {r.qty} units · Closes {date(r.expires)}
                  </p>
                  <p>
                    Quotes shown are from the current quotes page, ordered by
                    total.
                  </p>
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
                        {q.terms} · Freight included {money(q.freight)} · Valid
                        until {date(q.expires)}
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
                        <Field
                          name="total"
                          label="Delivered total (₹)"
                          type="number"
                        />
                        <Field
                          type="number"
                          name="freight"
                          label="Freight included (₹)"
                          defaultValue={0}
                          min={0}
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
              {leads.length} inquiries on this page ·{" "}
              {leads.filter((l) => l.qualified).length} qualified on this page
            </p>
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
                        <strong>{m.sender === me.org ? "You" : l.name}</strong> · {date(m.created)}
                        <p>{m.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {(seller || buyer) &&
                  form("message", "Send message", <Field name="body" label="Reply" maxLength={1000} />, { id: l.id }, null, "Message sent")}
                {seller && (
                  <details>
                    <summary>Pipeline: {l.tracking?.stage || "new"}</summary>
                    <div key={(l.tracking?.stage || "") + (l.tracking?.note || "")}>
                      {form(
                        "track_lead",
                        "Save stage",
                        <>
                          <Field name="stage" label="Stage" options={["new", "contacted", "quoted", "negotiation", "won", "lost"]} defaultValue={l.tracking?.stage || "new"} />
                          <Field name="note" label="Private note" maxLength={1000} required={false} defaultValue={l.tracking?.note || ""} />
                        </>,
                        { id: l.id },
                        null,
                        "Lead updated",
                      )}
                    </div>
                  </details>
                )}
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
              {orders.length} purchase orders on this page ·{" "}
              {money(orders.reduce((s, o) => s + o.total, 0))} ordered on this
              page
            </p>
            {orders.map((o) => (
              <section key={o.id}>
                PO #{o.id} · {o.title} · {money(o.total)} · {date(o.created)}
                {o.stars && <p>Rating: {o.stars} of 5</p>}
                {buyer && !o.stars &&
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
        )}
        {page === "Membership" && owner && checkout?.mode === "fixture" && (
          <>
            <section>
              <h2>{me.plan} plan</h2>
              <p>
                {mine.filter((l) => l.published).length} of {plans[me.plan][1]}{" "}
                listings shown on this page (partial count) · Razorpay test
                simulation · No real charges. Paid access lasts one month. Plan
                changes take effect immediately. Downgrades keep the oldest
                listings within the limit.
              </p>
              <div className="chips">
                {me.plan !== "Free" && (
                  <>
                    {button(
                      "Renew one month",
                      "billing",
                      { plan: me.plan, revision: me.revision },
                      "Simulated renewal recorded",
                      "Renew this sandbox subscription?",
                    )}
                    {button(
                      "Refund latest payment",
                      "billing",
                      { plan: me.plan, revision: me.revision, refund: true },
                      "Simulated refund recorded",
                      "Refund the last payment and return to Free?",
                    )}
                  </>
                )}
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
        {page === "Membership" && owner && checkout?.mode !== "fixture" && (
          <>
            <section>
              <h2>{me.plan} plan</h2>
              <p>{checkout?.mode === "provider_fixture"
                ? "Offline provider fixture · No real charges or outbound checkout links."
                : checkout?.mode === "razorpay_test"
                  ? "Razorpay test checkout · Test payments only."
                  : "Provider checkout unavailable."}</p>
              {providerMode && <p>Billing status: {billingStatus}</p>}
              {inGrace && <p role="status">Payment is late. Access continues until {date(me.grace_until)}. The billing date does not change.</p>}
              <p>Payment confirmation can take a moment. Refresh membership to check the latest status.</p>
              <button disabled={busy} onClick={() => load(filter)}>Refresh membership</button>
              {providerMode && Object.entries(plans).filter(([plan]) => ["Pro", "Scale"].includes(plan)).map(([plan, [amount]]) => (
                <button key={plan}
                  disabled={busy || checkout.available !== true || !verified || activeIntent || activePlan}
                  onClick={() => act("provider_checkout", { plan }, null, "Checkout preparation pending")}
                >Prepare {plan} checkout · {money(amount)}/mo</button>
              ))}
              {checkout?.available !== true && <p>Checkout preparation unavailable.</p>}
              {activeIntent && <p>A checkout or subscription already exists. Refresh its status. Closed or uncertain requests require support review before another checkout.</p>}
              {activePlan && <p>Changes to another active plan are unavailable.</p>}
            </section>
            <section aria-label="Checkout intents">
              <h2>Recent checkouts · newest 25</h2>
              {!intents.length && <p>No checkouts.</p>}
              {intents.map((intent) => {
                const link = checkoutLink(intent);
                const status = ["pending", "halted"].includes(intent.provider_status)
                  ? billingLabels[intent.provider_status]
                  : { pending: "Payment pending", halted: "Payment needs attention", queued: "Preparing checkout", working: "Preparing checkout", ready: "Checkout ready", uncertain: "Needs review", failed: "Preparation failed", closed: "Subscription closed" }[intent.state] || "Pending";
                return <article key={intent.id} data-testid="checkout-intent">
                  <h3>{intent.plan} · {status}</h3>
                  <p>{date(intent.created)}</p>
                  {intent.state === "uncertain" && <p>Contact support before trying another checkout. The previous request may have succeeded.</p>}
                  {link && <a href={link} target="_blank" rel="noopener noreferrer">Open test checkout</a>}
                  {providerMode && ["ready", "closed"].includes(intent.state) && <>
                    <p>{reviewNotice}</p>
                    {form("provider_review_request", "Request cancellation review",
                      <Field name="reason" label="Cancellation review reason" maxLength={300} />,
                      { kind: "cancellation", intent: intent.id }, null,
                      "Cancellation review requested; renewals and access unchanged")}
                    {(() => {
                      const payments = settlements.filter((payment) => payment.intent === intent.id);
                      return payments.length > 0 && form("provider_review_request", "Request refund review", <>
                        <Field name="payment" label="Payment for refund review" options={payments.map((payment) => ({
                          value: payment.payment_id,
                          label: payment.plan + " · " + payment.currency + " " + (Number(payment.amountminor) / 100).toLocaleString("en-IN") + " · Paid access until " + date(payment.period_end),
                        }))} />
                        <Field name="reason" label="Refund review reason" maxLength={300} />
                      </>, { kind: "refund", intent: intent.id }, null,
                      "Refund review requested; no refund issued and access unchanged");
                    })()}
                  </>}
                </article>;
              })}
            </section>
            <section aria-label="Settlements">
              <h2>Payments</h2>
              {!settlements.length && <p>No payments.</p>}
              {settlements.map((settlement) => <article key={settlement.payment_id} data-testid="checkout-settlement">
                <strong>{Number(settlement.refundedminor) ? "paid, " + money(Number(settlement.refundedminor) / 100) + " refunded" : "paid"}</strong>
                <p>{settlement.plan} · {money(Number(settlement.amountminor) / 100)} · Paid access until {date(settlement.period_end)}</p>
              </article>)}
            </section>
            {providerMode && reviewHistory()}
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
        {page === "Review" && admin && providerMode && <>
          <button disabled={busy} onClick={() => load(filter)}>Refresh billing reviews</button>
          {reviewHistory()}
          <section aria-label="Refunds to review">
            <h2>Refunds to review</h2>
            <p>These refunds were made at the payment provider. Your decision changes access only. It does not send money.</p>
            {!checkout.refunds?.length && <p>No refunds are waiting.</p>}
            {checkout.refunds?.map((r) => <article key={r.payment_id}>
              <h3>{r.name}</h3>
              <p>{money(Number(r.refundedminor) / 100)} of {money(Number(r.paidminor) / 100)} refunded · Seen {date(r.observed)}</p>
              {form("refund_decide", "Record decision", <>
                <Field name="decision" label="Access for the refunded period" options={[{ value: "kept", label: "Keep access" }, { value: "ended", label: "End access now" }]} />
                <Field name="note" label="Reason" maxLength={300} />
              </>, { payment: r.payment_id }, null, "Decision recorded")}
            </article>)}
          </section>
        </>}
        {page === "Review" &&
          admin &&
          data.organizations.map((o) => (
            <section key={o.id}>
              <h3>{o.name}</h3>
              <p>
                {o.city} · {o.kind} · {o.plan} · {o.status}
              </p>
              {o.evidence && <p>Registry reference · {o.evidence}</p>}
              {o.status === "verified" &&
                button("Suspend business", "suspend", { id: o.id }, "Business suspended", "Suspend " + o.name + "? Its listings leave the marketplace.")}
              {o.status === "suspended" &&
                button("Restore business", "restore", { id: o.id }, "Business restored")}
              {o.status === "pending" &&
                form(
                  "reject",
                  "Return for correction",
                  <Field name="reason" label="Reason for return" />,
                  { id: o.id, version: o.version },
                )}
              {o.status === "pending" && !o.confirmed && (
                <p>Waiting for email confirmation</p>
              )}
              {o.status === "pending" &&
                o.confirmed &&
                button(
                  "Verify business",
                  "verify",
                  { id: o.id, version: o.version },
                  "Business verified",
                )}
            </section>
          ))}
        {page === "Audit" && admin && (
          <section className="card">
            <h2>Website, last 30 days</h2>
            <p>Counts of actions, not people. No visitor is identified.</p>
            {data.site.length ? (
              <ul>
                {data.site.map((s) => (
                  <li key={s.name}>
                    {s.name.replaceAll("_", " ")}: {s.total}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No visits recorded yet.</p>
            )}
          </section>
        )}
        {page === "Audit" &&
          admin &&
          data.events.map((e) => (
            <p key={e.id}>
              {date(e.created)} · Member {e.actor} · Organization {e.org} ·{" "}
              {e.action} #{e.target}
            </p>
          ))}
        {me && registry.some((p) => p.name === page) && (() => {
          const Feature = featurePages[page];
          return Feature ? <Feature key={page} me={me} api={api} run={act} busy={busy} move={move} plans={plans} data={data} /> : <p>This page is being built.</p>;
        })()}
        {(feedNames[page] || []).map(feedNavigation)}
        <footer>Local sandbox · Synthetic data · INR</footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
