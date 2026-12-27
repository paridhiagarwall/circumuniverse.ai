import { useCallback, useState } from "react";
import { toHash } from "../../route.js";
import { stageNames } from "../common.js";
import { Loaded, useCommand } from "../ui.jsx";
import { Board, DealTable } from "./Board.jsx";
import { DealPanel } from "./DealPanel.jsx";
import { MoveDialog } from "./MoveDialog.jsx";
import { NewDeal } from "./NewDeal.jsx";
import { SavedViews } from "./SavedViews.jsx";
import { explain, useDebounced } from "./hooks.js";
import { priorities } from "./stages.js";
const everything = { q: "", owner: "", priority: "", view: "board" };
export function Pipeline({ me, api, move, filter }) {
  const [shown, setShown] = useState(everything);
  const [deal, setDeal] = useState(filter?.deal || 0);
  const [route, setRoute] = useState(filter);
  const [ask, setAsk] = useState(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(0);
  const [notice, setNotice] = useState(null);
  const [touched, setTouched] = useState(0);
  // A link from another page can point at a different deal while this page is open.
  if (filter !== route) {
    setRoute(filter);
    setDeal(filter?.deal || 0);
  }
  const q = useDebounced(shown.q.trim());
  const board = useCommand(api, "crm_board", {
    q,
    owner: shown.owner ? Number(shown.owner) : undefined,
    priority: shown.priority,
  });
  const team = board.data?.team || [];
  const open = (id) => {
    setDeal(id);
    history.replaceState(null, "", toHash("Pipeline", { deal: id }));
  };
  const closePanel = useCallback(() => {
    setDeal(0);
    history.replaceState(null, "", toHash("Pipeline", {}));
  }, []);
  const closeAsk = useCallback(() => setAsk(null), []);
  const closeAdding = useCallback(() => setAdding(false), []);
  async function send(target, stage, reason) {
    setMoving(target.id);
    setNotice(null);
    try {
      await api("crm_move", { id: target.id, stage, reason, version: target.version });
      setNotice({ text: target.title + " moved to " + stageNames[stage] + "." });
      setAsk(null);
    } catch (e) {
      const stale = e.status === 409 && e.message.startsWith("Unavailable");
      const text = stale
        ? target.title +
          " did not move. Someone changed it after you opened it. The latest version is loaded now. Check it, then move it again."
        : target.title + " did not move. " + explain(e);
      setNotice({ text, bad: true });
      if (e.status === 409) setAsk(null);
      else throw Error(explain(e), { cause: e });
    } finally {
      setMoving(0);
      setTouched((n) => n + 1);
      board.reload();
    }
  }
  const drop = (target, stage) =>
    ["won", "lost"].includes(stage) ? setAsk({ deal: target, to: stage }) : send(target, stage).catch(() => {});
  const change = (key) => (e) => setShown({ ...shown, [key]: e.target.value });
  const filtered = Boolean(q || shown.owner || shown.priority);
  const message = notice && !(notice.bad && ask) && <p role={notice.bad ? "alert" : "status"}>{notice.text}</p>;
  return (
    <>
      <div className="tools">
        <label>
          Search deals
          <input type="search" value={shown.q} maxLength={100} onChange={change("q")} />
        </label>
        <label>
          Owner
          <select value={shown.owner} onChange={change("owner")}>
            <option value="">Everyone</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === me.id ? "Me" : m.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority
          <select value={shown.priority} onChange={change("priority")}>
            <option value="">Any</option>
            {priorities.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <SavedViews me={me} current={shown} apply={(view) => setShown({ ...everything, ...view })} />
          <button
            type="button"
            aria-pressed={shown.view === "table"}
            onClick={() => setShown({ ...shown, view: shown.view === "table" ? "board" : "table" })}
          >
            Table view
          </button>
          <button type="button" className="primary" onClick={() => setAdding(true)}>
            New deal
          </button>
        </div>
      </div>
      {!deal && message}
      <Loaded
        state={board}
        empty={({ deals }) =>
          !deals.length && (
            <section className="empty">
              <h2>{filtered ? "No deals match these filters" : "Your pipeline is empty"}</h2>
              <p>
                {filtered
                  ? "Clear the filters to see every open deal."
                  : "An inquiry or a quotation from the marketplace opens a deal here. You can also add one yourself."}
              </p>
              {filtered ? (
                <button type="button" onClick={() => setShown({ ...everything, view: shown.view })}>
                  Clear filters
                </button>
              ) : (
                <button type="button" onClick={() => move("Contacts")}>
                  Add a contact first
                </button>
              )}
            </section>
          )
        }
      >
        {({ stages, deals }) => (
          <>
            {shown.view === "table" ? (
              <DealTable stages={stages} deals={deals} team={team} open={open} askMove={(d) => setAsk({ deal: d })} />
            ) : (
              <Board
                stages={stages}
                deals={deals}
                team={team}
                moving={moving}
                open={open}
                askMove={(d) => setAsk({ deal: d })}
                drop={drop}
              />
            )}
            <p className="after">
              <small>
                Closed deals stay here for 90 days.
                {deals.length === 300 ? " Only the 300 newest deals are shown, so the totals are partial. Use the filters." : ""}
              </small>
            </p>
          </>
        )}
      </Loaded>
      {deal > 0 && (
        <DealPanel
          message={message}
          key={deal}
          id={deal}
          me={me}
          api={api}
          team={team}
          version={touched}
          changed={board.reload}
          askMove={(d) => setAsk({ deal: d })}
          onClose={closePanel}
        />
      )}
      {ask && <MoveDialog key={ask.deal.id} deal={ask.deal} to={ask.to} send={send} onClose={closeAsk} />}
      {adding && (
        <NewDeal
          api={api}
          team={team}
          onClose={closeAdding}
          onSaved={(id) => {
            setAdding(false);
            board.reload();
            open(id);
          }}
        />
      )}
    </>
  );
}
