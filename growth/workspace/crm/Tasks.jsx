import { useState } from "react";
import { noFilter } from "../common.js";
import { Field, Loaded, day, useCommand } from "../ui.jsx";
import { explain, formBody, useAction } from "./hooks.js";
import { OwnerField, Problem } from "./parts.jsx";
import { localDay } from "./stages.js";
function groupsOf(tasks) {
  const today = localDay();
  const open = tasks.filter((t) => !t.done);
  return [
    ["Late", open.filter((t) => t.late)],
    ["Today", open.filter((t) => !t.late && t.due && t.due <= today)],
    ["Upcoming", open.filter((t) => !t.late && (!t.due || t.due > today))],
    ["Done in the last 14 days", tasks.filter((t) => t.done)],
  ];
}
function TaskEditor({ api, task, team, reload }) {
  const { busy, error, perform } = useAction();
  const [open, show] = useState(false);
  // An owner who left is not in the list, so the person chooses a colleague.
  const owner = team.some((m) => m.id === task.owner) ? task.owner : "";
  return (
    <details open={open} onToggle={(e) => show(e.currentTarget.open)}>
      <summary>
        Change<span className="hidden"> {task.title}</span>
      </summary>
      {open && (
        <form
          className="fields"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = formBody(e.currentTarget);
            if (await perform(() => api("crm_save_task", { ...body, id: task.id }))) {
              show(false);
              reload();
            }
          }}
        >
          <Field name="title" label="Task" maxLength={200} defaultValue={task.title} />
          <Field name="due" label="Due (optional)" type="date" required={false} defaultValue={task.due || ""} />
          <OwnerField team={team} value={owner} required />
          <button disabled={busy}>Save task</button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await perform(() => api("crm_delete_task", { id: task.id }))) reload();
            }}
          >
            Delete task
          </button>
          <Problem>{error}</Problem>
        </form>
      )}
    </details>
  );
}
export function Tasks({ me, api, move }) {
  const state = useCommand(api, "crm_tasks");
  const { busy, error, perform } = useAction();
  const [pending, setPending] = useState(0);
  const [problem, setProblem] = useState("");
  async function toggle(task, done) {
    setPending(task.id);
    setProblem("");
    try {
      await api("crm_done_task", { id: task.id, done });
      await state.reload();
    } catch (e) {
      setProblem(task.title + " was not updated. " + explain(e));
    } finally {
      setPending(0);
    }
  }
  return (
    <Loaded state={state}>
      {({ tasks, team }) => (
        <>
          <section>
            <h2>Add a task</h2>
            <form
              className="fields"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (await perform(() => api("crm_save_task", formBody(form)))) {
                  form.reset();
                  state.reload();
                }
              }}
            >
              <Field name="title" label="What needs to happen" maxLength={200} />
              <Field name="due" label="Due (optional)" type="date" required={false} />
              <OwnerField team={team} value={me.id} required />
              <button disabled={busy}>Add task</button>
              <Problem>{error}</Problem>
            </form>
          </section>
          <Problem>{problem}</Problem>
          {!tasks.length && (
            <section className="empty">
              <h2>Nothing to do yet</h2>
              <p>Add a task above, or open a deal and write down its next step.</p>
              <button type="button" onClick={() => move("Pipeline")}>
                See your deals
              </button>
            </section>
          )}
          {groupsOf(tasks).map(
            ([name, list]) =>
              list.length > 0 && (
                <section key={name} className={name === "Late" ? "late" : undefined}>
                  <h2>
                    {name} <span className="column-count">{list.length}</span>
                  </h2>
                  <ul className="tasks">
                    {list.map((task) => (
                      <li key={task.id}>
                        <label className="task">
                          <input
                            type="checkbox"
                            checked={Boolean(task.done)}
                            disabled={pending === task.id}
                            onChange={(e) => toggle(task, e.target.checked)}
                          />
                          <span>
                            {task.title}
                            <small>
                              {[task.due ? "Due " + day(task.due) : "No due date", team.find((m) => m.id === task.owner)?.email]
                                .filter(Boolean)
                                .join(", ")}
                            </small>
                          </span>
                        </label>
                        {task.deal && (
                          <button
                            type="button"
                            className="link"
                            onClick={() => move("Pipeline", { ...noFilter, deal: task.deal })}
                          >
                            {task.deal_title}
                          </button>
                        )}
                        <TaskEditor api={api} task={task} team={team} reload={state.reload} />
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
          {tasks.length === 200 && <p>The first 200 tasks are shown. Complete some to see the rest.</p>}
        </>
      )}
    </Loaded>
  );
}
