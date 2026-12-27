import { useState } from "react";
import { stageNames } from "../common.js";
import { StageMark } from "../StageMark.jsx";
import { Field, Loaded, day, money, useCommand } from "../ui.jsx";
import { formBody, useAction } from "./hooks.js";
import { DealFields, OwnerField, Problem } from "./parts.jsx";
import { Window } from "../shell/Dialog.jsx";
import { sources, targets } from "./stages.js";
function describe({ kind, body }) {
  if (kind === "created") return "Created: " + (sources[body] || body);
  if (kind === "owner") return "Owner: " + body;
  if (kind !== "stage") return body;
  const [, from, to, rest] = body.match(/^(\w+) to (\w+)(.*)$/s) || [];
  return from ? "Moved from " + (stageNames[from] || from) + " to " + (stageNames[to] || to) + rest : body;
}
// One small form that sends a command and clears itself.
function Quick({ label, send, children }) {
  const { busy, error, perform } = useAction();
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (await perform(() => send(formBody(form)))) form.reset();
      }}
    >
      {children}
      <Problem>{error}</Problem>
      <button disabled={busy}>{label}</button>
    </form>
  );
}
function Details({ deal, team, api, refresh }) {
  const { busy, error, perform } = useAction();
  const [stale, setStale] = useState(false);
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = formBody(e.currentTarget);
        await perform(async () => {
          try {
            await api("crm_save_deal", { ...body, id: deal.id, version: deal.version });
          } catch (problem) {
            setStale(problem.status === 409 && problem.message.startsWith("Unavailable"));
            throw problem;
          }
          await refresh();
        });
      }}
    >
      <DealFields deal={deal} team={team} />
      {stale ? (
        <div role="alert" className="whole">
          Someone changed this deal after you opened it. Your edits are not saved.{" "}
          <button type="button" onClick={refresh}>
            Load the latest version
          </button>
        </div>
      ) : (
        <Problem>{error}</Problem>
      )}
      <button disabled={busy}>Save details</button>
    </form>
  );
}
function Task({ task, team, api, refresh }) {
  const { busy, error, perform } = useAction();
  const owner = team.find((m) => m.id === task.owner)?.email;
  return (
    <li>
      <label className="task">
        <input
          type="checkbox"
          checked={Boolean(task.done)}
          disabled={busy}
          onChange={(e) => {
            const done = e.target.checked;
            perform(async () => {
              await api("crm_done_task", { id: task.id, done });
              await refresh();
            });
          }}
        />
        <span>
          {task.title}
          <small>{[task.due ? "Due " + day(task.due) : "No due date", owner].filter(Boolean).join(", ")}</small>
        </span>
      </label>
      <Problem>{error}</Problem>
    </li>
  );
}
export function DealPanel({ id, me, api, team, version, message, changed, askMove, onClose }) {
  const state = useCommand(api, "crm_deal", { id, version });
  const refresh = async () => {
    await state.reload();
    changed();
  };
  const send = (action, body) => async (fields) => {
    await api(action, body(fields));
    await refresh();
    return true;
  };
  const title = state.data?.deal.title || "Deal";
  return (
    <Window title={title} className="panel" onClose={onClose}>
      {message}
      <Loaded state={state}>
        {({ deal, activity, tasks, messages }) => (
          <>
            <div className="row panel-stage">
              <StageMark stage={deal.stage} />
              {targets(deal.stage).length > 0 && (
                <button type="button" onClick={() => askMove(deal)}>
                  Move to…
                </button>
              )}
              <strong>{deal.value === null ? "No value set" : money(deal.value)}</strong>
            </div>
            {deal.lost_reason && <p>Lost: {deal.lost_reason}</p>}
            <dl className="facts">
              <dt>Contact</dt>
              <dd>
                {deal.name}
                {deal.company && deal.company !== deal.name ? ", " + deal.company : ""}
              </dd>
              {deal.email && (
                <>
                  <dt>Email</dt>
                  <dd>
                    <a href={"mailto:" + deal.email}>{deal.email}</a>
                  </dd>
                </>
              )}
              {deal.phone && (
                <>
                  <dt>Phone</dt>
                  <dd>
                    <a href={"tel:" + deal.phone.replace(/[^+0-9]/g, "")}>{deal.phone}</a>
                  </dd>
                </>
              )}
              <dt>Source</dt>
              <dd>
                {sources[deal.source] || deal.source}, {day(deal.created)}
              </dd>
            </dl>
            <h3>Details</h3>
            <Details key={deal.version} deal={deal} team={team} api={api} refresh={refresh} />
            <h3>Tasks</h3>
            {tasks.length ? (
              <ul className="tasks">
                {tasks.map((task) => (
                  <Task key={task.id} task={task} team={team} api={api} refresh={refresh} />
                ))}
              </ul>
            ) : (
              <p>No tasks for this deal. Add the next step below.</p>
            )}
            <Quick label="Add task" send={send("crm_save_task", (fields) => ({ ...fields, deal: deal.id }))}>
              <Field name="title" label="Next step" maxLength={200} />
              <Field name="due" label="Due (optional)" type="date" required={false} />
              <OwnerField team={team} value={me.id} required />
            </Quick>
            {deal.lead && (
              <>
                <h3>Messages</h3>
                {messages.length ? (
                  <ol className="thread" aria-label="Messages, newest first">
                    {messages.map((m) => (
                      <li key={m.id}>
                        <strong>{m.sender === me.org ? "You" : deal.name}</strong> <small>{day(m.created)}</small>
                        <p>{m.body}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No messages yet.</p>
                )}
                <Quick label="Send message" send={send("message", (fields) => ({ id: deal.lead, body: fields.body }))}>
                  <Field name="body" label="Reply to the buyer" maxLength={1000} />
                </Quick>
              </>
            )}
            <h3>Notes and activity</h3>
            <Quick label="Add note" send={send("crm_note", (fields) => ({ id: deal.id, body: fields.body }))}>
              <label className="whole">
                Private note
                <textarea name="body" required maxLength={1000} />
              </label>
            </Quick>
            <ol className="thread" aria-label="Activity, newest first">
              {activity.map((a) => (
                <li key={a.id} className={a.kind === "note" ? "note" : undefined}>
                  <p>{describe(a)}</p>
                  <small>{[day(a.at), a.actor || "CircumUniverse"].join(", ")}</small>
                </li>
              ))}
            </ol>
          </>
        )}
      </Loaded>
    </Window>
  );
}
