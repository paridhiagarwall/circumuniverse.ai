import { useState } from "react";
import { StageMark } from "../StageMark.jsx";
import { day, money } from "../ui.jsx";
import { localDay, targets, total } from "./stages.js";
const ownerName = (team, id) => team.find((m) => m.id === id)?.email.split("@")[0];
function Card({ deal, team, moving, open, askMove, drag }) {
  const owner = ownerName(team, deal.owner);
  const late = deal.due && localDay(new Date(deal.due)) < localDay();
  return (
    <li
      className="card"
      draggable={targets(deal.stage).length > 0}
      data-moving={moving || undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(deal.id));
        e.dataTransfer.effectAllowed = "move";
        drag(deal);
      }}
      onDragEnd={() => drag(null)}
    >
      <button type="button" className="link" onClick={() => open(deal.id)}>
        {deal.title}
      </button>
      <p>{deal.name}</p>
      <p className="card-facts">
        <strong>{deal.value === null ? "No value" : money(deal.value)}</strong>
        {deal.priority !== "normal" && (
          <span className={"priority " + deal.priority}>{deal.priority === "high" ? "High priority" : "Low priority"}</span>
        )}
      </p>
      {deal.due && (
        <small className={late ? "overdue" : undefined}>
          {late ? "Late task, " : "Next task "}
          {day(deal.due)}
        </small>
      )}
      {deal.lost_reason && <small>Lost: {deal.lost_reason}</small>}
      {deal.tags.length > 0 && <small>{deal.tags.join(", ")}</small>}
      <div className="card-foot">
        <small>{owner || "No owner"}</small>
        {targets(deal.stage).length > 0 && (
          <button type="button" disabled={moving} onClick={() => askMove(deal)}>
            Move to…<span className="hidden"> {deal.title}</span>
          </button>
        )}
      </div>
    </li>
  );
}
export function Board({ stages, deals, team, moving, open, askMove, drop }) {
  const [dragged, setDragged] = useState(null);
  const [over, setOver] = useState("");
  const drag = (deal) => {
    setDragged(deal);
    setOver("");
  };
  return (
    // The board scrolls sideways, so the keyboard must be able to reach it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="board" role="region" aria-label="Deals by stage" tabIndex={0}>
      {stages.map((stage) => {
        const cards = deals.filter((deal) => deal.stage === stage);
        const allowed = dragged && targets(dragged.stage).includes(stage);
        const unpriced = cards.filter((deal) => deal.value === null).length;
        return (
          <div
            key={stage}
            className="column"
            data-drop={allowed ? (over === stage ? "over" : "open") : undefined}
            onDragOver={(e) => {
              if (!allowed) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (over !== stage) setOver(stage);
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver("")}
            onDrop={(e) => {
              e.preventDefault();
              if (allowed) drop(dragged, stage);
              drag(null);
            }}
          >
            <div className="column-head">
              <h2>
                <StageMark stage={stage} /> <span className="column-count">{cards.length}</span>
              </h2>
              <p>
                {unpriced < cards.length || !cards.length ? money(total(cards)) : null}
                {unpriced > 0 && <small> {unpriced} without a value</small>}
              </p>
            </div>
            {cards.length > 0 ? (
              <ul>
                {cards.map((deal) => (
                  <Card
                    key={deal.id}
                    deal={deal}
                    team={team}
                    moving={moving === deal.id}
                    open={open}
                    askMove={askMove}
                    drag={drag}
                  />
                ))}
              </ul>
            ) : (
              <p className="column-empty">No deals</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function DealTable({ stages, deals, team, open, askMove }) {
  const sorted = [...deals].sort((a, b) => stages.indexOf(a.stage) - stages.indexOf(b.stage));
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="scroll sheet" role="region" aria-label="Deals" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {["Deal", "Contact", "Stage", "Value", "Priority", "Owner", "Next task"].map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
            <th scope="col">
              <span className="hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((deal) => (
            <tr key={deal.id}>
              <th scope="row">
                <button type="button" className="link" onClick={() => open(deal.id)}>
                  {deal.title}
                </button>
              </th>
              <td>{deal.name}</td>
              <td>
                <StageMark stage={deal.stage} />
              </td>
              <td>{deal.value === null ? "Not set" : money(deal.value)}</td>
              <td>{deal.priority[0].toUpperCase() + deal.priority.slice(1)}</td>
              <td>{ownerName(team, deal.owner) || "Nobody"}</td>
              <td>{deal.due ? day(deal.due) : "None"}</td>
              <td>
                {targets(deal.stage).length > 0 && (
                  <button type="button" onClick={() => askMove(deal)}>
                    Move to…<span className="hidden"> {deal.title}</span>
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
