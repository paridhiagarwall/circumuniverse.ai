import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { noFilter, recall, remember } from "../common.js";
import { day } from "../ui.jsx";
import { Brand } from "./Brand.jsx";
import { Dialog } from "./Dialog.jsx";
import { Navigation } from "./Sidebar.jsx";
import { SkipLink } from "./PublicHeader.jsx";
import { Popover } from "./Popover.jsx";
import { groupOf } from "./navigation.js";
import { markRead, readNotice } from "./notices.js";
import { useThemeChoice } from "./theme.js";
const Palette = lazy(() => import("./Palette.jsx"));

const small = matchMedia("(max-width: 1023px)");
const watch = (change) => {
  small.addEventListener("change", change);
  return () => small.removeEventListener("change", change);
};
function Breadcrumb({ me, page, store, move }) {
  const group = groupOf(page, me);
  return (
    <nav aria-label="Breadcrumb" className="crumbs">
      <ol>
        {store ? (
          <li>
            <a
              href="#/discover"
              onClick={(e) => {
                e.preventDefault();
                move("Discover");
              }}
            >
              Marketplace
            </a>
          </li>
        ) : (
          group && group !== page && <li className="crumb-group">{group}</li>
        )}
        <li aria-current="page">{store || page}</li>
      </ol>
    </nav>
  );
}
function Notices({ api, me, data, move, track }) {
  const unread = data.unread || 0;
  return (
    <Popover
      className="icon-button"
      title="Latest notices"
      button={
        <>
          <Bell size={19} aria-hidden="true" />
          {unread > 0 && (
            <span className="badge" aria-hidden="true">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
          <span className="hidden">{unread ? "Latest notices, " + unread + " unread" : "Latest notices"}</span>
        </>
      }
    >
      {(close) => {
        const open = (page, filter) => {
          close();
          move(page, filter);
        };
        return (
          <>
            <p className="panel-title">{unread ? unread + " unread" : "Nothing unread"}</p>
            {!data.notifications?.length && <p>New inquiries, quotations, orders and messages appear here.</p>}
            <ul className="notices">
              {data.notifications?.slice(0, 6).map((n) => {
                const { title, page, filter } = readNotice(n, me);
                return (
                  <li key={n.id} data-unread={!n.read || undefined}>
                    <button
                      type="button"
                      onClick={() => {
                        track("notification_opened", { id: n.id });
                        markRead(api, n).then(() => open(page || "Notifications", filter));
                      }}
                    >
                      <strong>
                        {title}
                        {!n.read && <span className="hidden"> (unread)</span>}
                      </strong>
                      <span>{n.subject}</span>
                      {n.body && <span>{n.body}</span>}
                      <small>{day(n.created)}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button type="button" className="plain wide" onClick={() => open("Notifications")}>
              See all notices
            </button>
          </>
        );
      }}
    </Popover>
  );
}
function Account({ me, busy, signOut }) {
  const [theme, setTheme] = useThemeChoice();
  return (
    <Popover
      className="account-button"
      button={
        <>
          <span className="avatar" aria-hidden="true">
            {me.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="account-name">{me.name}</span>
          <span className="hidden">, account menu</span>
        </>
      }
    >
      {() => (
        <>
          <p className="panel-title">{me.name}</p>
          <p className="panel-note">
            {me.email}
            <br />
            Role: {me.role}
          </p>
          <fieldset className="themes">
            <legend>Theme</legend>
            {[
              ["system", "System"],
              ["light", "Light"],
              ["dark", "Dark"],
            ].map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setTheme(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <a className="panel-link" href="/">
            About CircumUniverse
          </a>
          <button type="button" className="wide" disabled={busy} onClick={signOut}>
            <LogOut size={17} aria-hidden="true" /> Sign out
          </button>
        </>
      )}
    </Popover>
  );
}
// `locked` stops background requests. A refused request would end the page that shows recovery codes.
export default function Shell({ me, data, page, store, api, busy, move, track, signOut, locked, children }) {
  const narrow = useSyncExternalStore(watch, () => small.matches);
  const [collapsed, setCollapsed] = useState(() => recall("cu-sidebar") === "collapsed");
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const closePalette = useCallback(() => setPalette(false), []);
  const lock = useRef(locked);
  useEffect(() => {
    lock.current = locked;
  });
  useEffect(() => {
    const key = (e) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (lock.current) return;
      setPalette((open) => !open && !document.querySelector("dialog[open]"));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const navigation = (
    <Navigation
      me={me}
      page={page}
      unread={data.unread}
      collapsed={collapsed && !narrow}
      open={(name) => {
        setDrawer(false);
        move(name, noFilter);
      }}
    />
  );
  const tight = collapsed && !narrow;
  return (
    <div className="shell" data-collapsed={tight || undefined}>
      <SkipLink />
      {!narrow && (
        <aside className="side" aria-label="Sidebar">
          <Brand onClick={() => move("Discover")} />
          {navigation}
          <button
            type="button"
            className="collapse"
            title={tight ? "Expand sidebar" : undefined}
            onClick={() => {
              setCollapsed(!collapsed);
              remember("cu-sidebar", collapsed ? "open" : "collapsed");
            }}
          >
            {tight ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
            <span className="label">{tight ? "Expand sidebar" : "Collapse sidebar"}</span>
          </button>
        </aside>
      )}
      {narrow && drawer && (
        <Dialog label="Navigation" className="drawer" onClose={closeDrawer}>
          <div className="drawer-head">
            <Brand
              onClick={() => {
                setDrawer(false);
                move("Discover");
              }}
            />
            <button type="button" className="icon-button" onClick={closeDrawer}>
              <X size={20} aria-hidden="true" />
              <span className="hidden">Close navigation</span>
            </button>
          </div>
          {navigation}
        </Dialog>
      )}
      <div className="stagearea">
        <header className="bar-top">
          {narrow && (
            <button type="button" className="icon-button" aria-haspopup="dialog" onClick={() => setDrawer(true)}>
              <Menu size={20} aria-hidden="true" />
              <span className="hidden">Open navigation</span>
            </button>
          )}
          <Breadcrumb me={me} page={page} store={store} move={move} />
          <button
            type="button"
            className="finder"
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
            disabled={locked}
            onClick={() => setPalette(true)}
          >
            <Search size={17} aria-hidden="true" />
            <span className="finder-label">Quick find</span>
            <kbd aria-hidden="true">{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>
          </button>
          {data.notifications && me.status === "verified" && me.kind !== "platform" && (
            <Notices api={api} me={me} data={data} move={move} track={track} />
          )}
          <Account me={me} busy={busy} signOut={signOut} />
        </header>
        {children}
      </div>
      {palette && (
        <Suspense fallback={null}>
          <Palette me={me} api={api} move={move} onClose={closePalette} />
        </Suspense>
      )}
    </div>
  );
}
