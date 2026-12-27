import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, LogOut, Orbit } from "lucide-react";
import "./style.css";
import { fromHash, pagesFor, toHash } from "./route.js";
import { registry } from "./workspace/registry.js";
import { noFilter as empty } from "./workspace/common.js";
import { Discover } from "./workspace/market.jsx";
import { Auth, JoinTeam, Recover, ResetPassword } from "./workspace/sign-in.jsx";
import { PageBoundary, Unbuilt } from "./workspace/shell/PageBoundary.jsx";
import { Field } from "./workspace/ui.jsx";

// Pages outside the public marketplace load on first use.
const page = (load, pick) => lazy(async () => ({ default: pick(await load()) || Unbuilt }));
const home = () => import("./workspace/home.jsx"),
  trade = () => import("./workspace/trade.jsx"),
  account = () => import("./workspace/account.jsx"),
  platform = () => import("./workspace/platform.jsx");
const modules = {
  crm: () => import("./workspace/crm.jsx"),
  catalog: () => import("./workspace/catalog.jsx"),
  console: () => import("./workspace/console.jsx"),
  engage: () => import("./workspace/engage.jsx"),
};
const publicViews = { "Sign in": Auth, Register: Auth, Recover, "Reset password": ResetPassword, "Join team": JoinTeam };
const memberViews = {
  Dashboard: page(home, (m) => m.Dashboard),
  Notifications: page(home, (m) => m.Notifications),
  Storefront: page(trade, (m) => m.Storefront),
  Requests: page(trade, (m) => m.Requests),
  Leads: page(trade, (m) => m.Leads),
  Orders: page(trade, (m) => m.Orders),
  Campaigns: page(trade, (m) => m.Campaigns),
  Membership: page(
    () => import("./workspace/membership.jsx"),
    (m) => m.Membership,
  ),
  "Account security": page(account, (m) => m.AccountSecurity),
  Team: page(account, (m) => m.Team),
  Review: page(platform, (m) => m.Review),
  Audit: page(platform, (m) => m.Audit),
};
const featureViews = Object.fromEntries(registry.map(({ name, module }) => [name, page(modules[module], (m) => m.pages[name])]));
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
    const fingerprint = retryable && JSON.stringify([data?.me?.id, action, body]);
    if (retryable && !pending.current.has(fingerprint)) pending.current.set(fingerprint, crypto.randomUUID());
    const res = await fetch("/v1/" + action, {
      method: body ? "POST" : "GET",
      headers: {
        ...(retryable ? { "Idempotency-Key": pending.current.get(fingerprint) } : {}),
        "Content-Type": "application/json",
        "X-Workspace": "growth",
      },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    if (
      retryable &&
      res.status < 500 &&
      !(
        ["provider_checkout", "provider_review_request", "provider_review_decide"].includes(action) &&
        [408, 429].includes(res.status)
      )
    )
      pending.current.delete(fingerprint);
    if (res.status === 401 && data?.me && (!action.startsWith("mfa_") || action === "mfa_status")) {
      set(null);
      move("Sign in");
    }
    if (!res.ok) throw Object.assign(Error(result.error), { status: res.status });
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
    if (hash !== (location.hash || "#/discover")) history.pushState(null, "", hash);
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
      fail(e instanceof TypeError ? "Connection interrupted. Retry the same form to check your submission." : e.message);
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
            else if (field.name === "listing" || field.type === "number") body[field.name] = Number(field.value);
          if (await act(action, { ...body, ...extra }, next, notice)) el.reset();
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
  const { me, plans } = data;
  const tabs = me ? pagesFor(me) : ["Discover"];
  const button = (label, action, body, message, confirmText) => (
    <button
      disabled={busy}
      onClick={() => {
        if (!confirmText || window.confirm(confirmText)) act(action, body, null, message);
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
          {name}: {data[name]?.length || 0} shown on this page · Partial totals only.
        </p>
        <button disabled={busy || !filter[name + "Cursor"]} onClick={() => move(page, { ...filter, [name + "Cursor"]: "" })}>
          First {name}
        </button>
        <button disabled={busy || !meta.more} onClick={() => move(page, { ...filter, [name + "Cursor"]: meta.next })}>
          Next {name}
        </button>
      </section>
    );
  }
  function view() {
    const kit = { me, api, busy, move, data, page, filter, act, form, button, load, fail };
    if (page === "Discover") return <Discover {...kit} />;
    const Public = publicViews[page];
    if (Public) return <Public {...kit} />;
    if (!me || !pagesFor(me).includes(page)) return null;
    const Feature = featureViews[page];
    // Feature pages get this contract only.
    if (Feature) return <Feature me={me} api={api} run={act} busy={busy} move={move} plans={plans} data={data} filter={filter} />;
    const View = memberViews[page];
    return (
      <View
        {...kit}
        {...(page === "Account security"
          ? { wait, tell, set, stopLoads: () => ++seq.current, security, setSecurity, securityEpoch }
          : {})}
      />
    );
  }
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
              <button key={t} aria-current={t === page ? "page" : undefined} onClick={() => move(t)}>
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
        {me?.kind === "buyer" && me.status === "pending" && <p>Business review pending. Buying opens after verification.</p>}
        {me && data.review && !data.review.confirmed && (
          <section>
            <h2>Confirm your business email</h2>
            <p>Use the confirmation token from the private sandbox mailbox.</p>
            {form("confirm", "Confirm email", <Field label="Confirmation token" name="token" />, {}, null, "Email confirmed")}
            {button("Send another token", "resend", {}, "Check the sandbox mailbox")}
          </section>
        )}
        {me?.status === "rejected" && (
          <section>
            <h2>Registration needs an update</h2>
            <p>{data.review?.reason}</p>
            {form(
              "resubmit",
              "Submit for review",
              <Field label="Updated business registry reference" name="evidence" maxLength={160} />,
            )}
          </section>
        )}
        {page !== "Discover" && <h1>{page}</h1>}
        <PageBoundary key={page}>
          <Suspense fallback={<p>Loading…</p>}>{view()}</Suspense>
        </PageBoundary>
        {(feedNames[page] || []).map(feedNavigation)}
        <footer>Local sandbox · Synthetic data · INR</footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
