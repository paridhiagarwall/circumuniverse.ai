import { SuspensionNotice } from "./workspace/account-help.jsx";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/anybody/wdth.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./style.css";
import { firstPage, fromHash, pagesFor, publicPages, signInPages, toHash } from "./route.js";
import { registry } from "./workspace/registry.js";
import { draft, forReader, newAccount, noFilter as empty, problem, whyClosed } from "./workspace/common.js";
import { creates, settled } from "./workspace/creates.js";
import { measuredName } from "./workspace/measured.js";
import { Discover } from "./workspace/market.jsx";
import { Auth, ConfirmEmail, JoinTeam, Recover, ResetPassword } from "./workspace/sign-in.jsx";
import { PageBoundary, Unbuilt } from "./workspace/shell/PageBoundary.jsx";
import { PublicHeader } from "./workspace/shell/PublicHeader.jsx";
import { Field } from "./workspace/ui.jsx";

const Shell = lazy(() => import("./workspace/shell/Shell.jsx"));
// Pages outside the public marketplace load on first use.
const page = (load, pick) => lazy(async () => ({ default: pick(await load()) || Unbuilt }));
const home = () => import("./workspace/home.jsx"),
  trade = () => import("./workspace/trade.jsx"),
  account = () => import("./workspace/account.jsx"),
  platform = () => import("./workspace/platform.jsx");
const publicViews = { "Sign in": Auth, Register: Auth, "Confirm email": ConfirmEmail, Recover, "Reset password": ResetPassword, "Join team": JoinTeam };
const VerificationDocuments = page(
  () => import("./workspace/evidence.jsx"),
  (m) => m.VerificationDocuments,
);
const memberViews = {
  Dashboard: page(home, (m) => m.Dashboard),
  Notifications: page(home, (m) => m.Notifications),
  Storefront: page(trade, (m) => m.Storefront),
  Requests: page(trade, (m) => m.Requests),
  Leads: page(trade, (m) => m.Leads),
  Orders: page(trade, (m) => m.Orders),
  Membership: page(
    () => import("./workspace/membership.jsx"),
    (m) => m.Membership,
  ),
  "Account security": page(account, (m) => m.AccountSecurity),
  Team: page(account, (m) => m.Team),
  Review: page(platform, (m) => m.Review),
  Audit: page(platform, (m) => m.Audit),
};
// A registry entry names its file, so a new module needs no change here.
const modules = import.meta.glob([
  "./workspace/*.jsx",
  "!./workspace/{ui,account-help,evidence,market,sign-in,StageMark,billing-reviews,home,trade,evidence,account,membership,platform}.jsx",
]);
const featureViews = Object.fromEntries(
  registry.map(({ name, module }) => [name, page(modules[`./workspace/${module}.jsx`], (m) => m.pages[name])]),
);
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
  const wanted = useRef(null);
  const [network, setNetwork] = useState("");
  async function api(action, body) {
    const retryable = body && creates.has(action);
    const fingerprint = retryable && JSON.stringify([data?.me?.id, action, body]);
    if (retryable && !pending.current.has(fingerprint)) pending.current.set(fingerprint, crypto.randomUUID());
    const res = await fetch("/v1/" + action, {
      method: body ? "POST" : "GET",
      headers: {
        ...(retryable ? { "Idempotency-Key": pending.current.get(fingerprint) } : {}),
        "Content-Type": "application/json",
        "X-Workspace": "growth",
        ...(data?.me ? { "X-Member": String(data.me.id) } : {}),
      },
      body: JSON.stringify(body),
    });
    const result = await res.json().catch((e) => {
      if (e instanceof TypeError) throw e;
      // A proxy answers with its own page when the service is down.
      throw Object.assign(Error("The service is not available. Try again in a minute."), { status: res.status });
    });
    // Another tab of this browser signed in with a different account. Nothing was done, and the page follows that account.
    if (res.headers.get("X-Account") === "other") load(filter);
    if (retryable && settled(res.status)) pending.current.delete(fingerprint);
    const ended = res.status === 401 && data?.me && (!action.startsWith("mfa_") || action === "mfa_status");
    if (ended) {
      set(null);
      onEnd.current(page, filter, true);
    }
    if (!res.ok) throw Object.assign(Error(forReader(result.error, data?.me)), { status: res.status, ended });
    return result;
  }
  async function load(f, requestedPage = page) {
    const ticket = ++seq.current;
    try {
      const d = await api("state?" + new URLSearchParams(f));
      if (ticket === seq.current) {
        set(d);
        setNetwork("");
        // Another tab signed in with a different account. Text in open forms is gone, so the page says why.
        const other = data?.me && d.me && data.me.id !== d.me.id ? "Another account is signed in in this browser now. The page shows that account." : "";
        if (other) fail(other);
        if (pagesFor(d.me).includes(requestedPage)) return;
        if (!d.me) return onEnd.current(requestedPage, f, Boolean(data?.me));
        ++securityEpoch.current;
        const instead = firstPage(d.me);
        history.replaceState(null, "", toHash(instead, empty));
        go(instead);
        filterBy(empty);
        fail(other);
        // Everyone has a first page, so nobody needs a reason for it. Sign-in pages mean "already signed in".
        if (requestedPage !== "Dashboard" && !publicPages.includes(requestedPage)) tell(whyClosed(d.me, requestedPage));
      }
    } catch (e) {
      if (ticket === seq.current) setNetwork(e instanceof TypeError ? "Could not refresh. Check your connection." : "Could not refresh. " + e.message);
    }
  }
  // Use is counted for customers only. A lost count never disturbs the page.
  function track(name, body) {
    if (data?.me && data.me.kind !== "platform") api("track_use", { name, ...body }).catch(() => {});
  }
  const onBack = useRef();
  const onUse = useRef();
  const onEnd = useRef();
  function move(p, f = empty) {
    if (!draft.leave()) return;
    const hash = toHash(p, f);
    if (hash !== (location.hash || "#/discover")) history.pushState(null, "", hash);
    show(p, f);
    // The page stays mounted, so its own lists read their data again.
    if (p === page) dispatchEvent(new Event("cu-stale"));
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
    if (!signInPages.includes(p)) wanted.current = null;
    go(p);
    filterBy(f);
    tell("");
    fail("");
    load(f, p);
    window.scrollTo(0, 0);
  }
  // The page that a visitor asked for. It opens after sign-in.
  function askToSignIn(target, f, ended) {
    history.replaceState(null, "", toHash("Sign in", empty));
    show("Sign in", empty);
    wanted.current = { page: target, filter: f };
    tell(ended ? "Your session ended. Sign in to return to " + target + "." : "Sign in to open " + target + ".");
  }
  useEffect(() => {
    // The browser changed the address already. When the person stays, the address comes back.
    onBack.current = (p, f) => (draft.leave() ? show(p, f) : history.pushState(null, "", toHash(page, filter)));
    onUse.current = track;
    onEnd.current = askToSignIn;
  });
  useEffect(() => {
    document.title = page + " · CircumUniverse";
  }, [page]);
  const person = data?.me?.id,
    counted = measuredName(page),
    search = page === "Discover" ? filter.q : "",
    supplier = page === "Discover" ? data?.store?.id : 0;
  useEffect(() => {
    if (person && counted) onUse.current("page_viewed", { page: counted });
  }, [person, counted]);
  useEffect(() => {
    if (person && search) onUse.current("marketplace_searched");
  }, [person, search]);
  useEffect(() => {
    if (person && supplier) onUse.current("supplier_viewed", { id: supplier });
  }, [person, supplier]);
  useEffect(() => {
    const open = () => {
      const route = fromHash(location.hash);
      onBack.current(route.page, route.filter);
    };
    open();
    window.addEventListener("popstate", open);
    return () => window.removeEventListener("popstate", open);
  }, []);
  async function act(action, body, next, message) {
    wait(true);
    fail("");
    tell("");
    try {
      const answer = await api(action, body);
      if (action === "logout") {
        pending.current.clear();
        set(null);
      }
      if (action === "register") newAccount.email = body.email;
      // A new business is not verified yet, so only the marketplace can open again.
      const back = action === "login" || (action === "confirm" && wanted.current?.page === "Discover") ? wanted.current : null;
      if (back) move(back.page, back.filter);
      else if (next) move(next);
      else await load(filter);
      tell((typeof message === "function" ? message(answer) : message) || "Saved");
      return true;
    } catch (e) {
      if (e.ended) return false;
      // The form keeps what the person typed. Only the record behind it is read again.
      if (e.status === 409) {
        dispatchEvent(new Event("cu-stale"));
        await load(filter);
      }
      fail(problem(e));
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
      {network}
      <button onClick={() => load(filter)}>Retry</button>
    </div>
  );
  if (!data) return <main>{network ? retry : "Opening marketplace…"}</main>;
  const { me, plans } = data;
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
    Leads: ["leads"],
    Membership: ["mine", "payments"],
    Review: ["organizations"],
    Audit: ["events"],
  };
  function feedNavigation(name) {
    const meta = data.feeds?.[name];
    // One full page needs no controls.
    if (!meta || (!meta.more && !filter[name + "Cursor"])) return null;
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
    const kit = { me, api, busy, move, data, page, filter, act, form, button, load, tell, fail, track };
    const comeBack = (target) => (wanted.current = target);
    if (page === "Discover") return <Discover {...kit} comeBack={comeBack} />;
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
  const content = (
    <main id="content" tabIndex={-1} data-page={page}>
      {network && retry}
      {error && <p role="alert">{error}</p>}
      {msg && <p role="status">{msg}</p>}
      {page !== "Help" && <SuspensionNotice me={me} data={data} run={act} busy={busy} move={move} />}
      {me?.status === "pending" && <p>Business review pending. {me.kind === "buyer" ? "Buying" : "Selling"} opens after verification.</p>}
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
      {["pending", "rejected"].includes(me?.status) && ["owner", "buyer"].includes(me.role) && (
        <Suspense fallback={<p>Loading…</p>}>
          <VerificationDocuments api={api} run={act} busy={busy} />
        </Suspense>
      )}
      {page !== "Discover" && <h1>{page}</h1>}
      <PageBoundary key={page + (me?.id ?? "")}>
        <Suspense fallback={<p>Loading…</p>}>{view()}</Suspense>
      </PageBoundary>
      {(feedNames[page] || []).map(feedNavigation)}
      <footer>Local sandbox · Synthetic data · INR</footer>
    </main>
  );
  if (!me)
    return (
      <>
        <PublicHeader page={page} move={move} />
        {content}
      </>
    );
  return (
    <Suspense fallback={<main>Opening workspace…</main>}>
      <Shell
        me={me}
        data={data}
        page={page}
        store={page === "Discover" && filter.store ? data.store?.name || "Supplier" : ""}
        api={api}
        busy={busy}
        move={move}
        track={track}
        locked={Boolean(security?.recoveryCodes)}
        signOut={() => {
          if (!draft.leave()) return;
          ++securityEpoch.current;
          setSecurity(null);
          act("logout", {}, "Discover", "Signed out");
        }}
      >
        {content}
      </Shell>
    </Suspense>
  );
}
createRoot(document.getElementById("root")).render(<App />);
