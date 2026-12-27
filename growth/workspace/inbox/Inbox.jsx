import { useRef, useState } from "react";
import { Pager, Suspended } from "../procurement/parts.jsx";
import { moment } from "../procurement/labels.js";
import "../procurement/procurement.css";
import { noFilter } from "../common.js";
import { Loaded, useCommand } from "../ui.jsx";
import { Conversation } from "./Conversation.jsx";
import "./inbox.css";
import { usePolling } from "./usePolling.js";
export function Inbox({ me, api, run, busy, move, filter }) {
  const [view, show] = useState({ q: "", unread: false, page: 0 }), id = Number(filter?.thread) || null, state = useCommand(api, "inbox", view), list = useRef(null);
  const open = (thread) => move("Inbox", thread ? { ...noFilter, thread } : noFilter);
  usePolling(state.reload);
  const close = () => { const from = id; open(null); setTimeout(() => list.current?.querySelector(`[data-thread="${from}"]`)?.focus()); };
  return (
    <div className="trade inbox" data-open={Boolean(id)}>
      <section className="list" aria-labelledby="threads-title" ref={list}>
        <h2 id="threads-title">Conversations{state.data?.unread ? ` (${state.data.unread} unread)` : ""}</h2>
        <form className="fields" role="search" onSubmit={(e) => { e.preventDefault(); show({ ...view, q: new FormData(e.currentTarget).get("q"), page: 0 }); }}>
          <label>Search<input name="q" type="search" maxLength={100} /></label>
          <button>Search</button>
        </form>
        <label className="pick"><input type="checkbox" checked={view.unread} onChange={(e) => show({ ...view, unread: e.target.checked, page: 0 })} />Unread only</label>
        <Loaded state={state} empty={(d) => !d.threads.length && <p>{view.q || view.unread ? "No conversation matches." : me.kind === "buyer" ? "No conversations yet. Send an inquiry from Discover." : "No conversations yet. An inquiry from a buyer appears here."}</p>}>
          {(d) => <ul className="threads">{d.threads.map((t) => <li key={t.id}>
            <button data-thread={t.id} aria-current={t.id === id ? "true" : undefined} onClick={() => open(t.id)}>
              <strong>{t.name}{t.unread > 0 && <> <span className="badge">{t.unread}<span className="hidden"> unread</span></span></>}</strong>
              <Suspended of={t} />
              {t.title}
              <small>{t.mine ? "You: " : ""}{t.preview || "No messages yet"}</small>
              <small>{moment(t.at)}</small>
            </button>
          </li>)}</ul>}
        </Loaded>
        <Pager page={view.page} more={state.data?.more} busy={state.loading} go={(page) => show({ ...view, page })} />
      </section>
      {id ? <Conversation key={id} id={id} api={api} run={run} busy={busy} move={move} close={close} changed={state.reload} />
        : <section className="pane"><p>Choose a conversation to read it.</p></section>}
    </div>
  );
}
