import { noFilter as empty, rolesOf } from "./common.js";
import { pagesFor } from "../route.js";
import { StageMark } from "./StageMark.jsx";
import { readNotice } from "./shell/notices.js";
import { ChosenPlan, Setup } from "./home/Setup.jsx";
import { Guidance } from "./home/Guidance.jsx";
import { Loaded, day, money, useCommand } from "./ui.jsx";
// The first step that the records show as missing.
function nextStep(me, data) {
  const { buyer } = rolesOf(me),
    sum = data.summary || {};
  if (buyer) {
    if (!sum.Requests)
      return {
        title: "Ask suppliers for a price",
        text: "Describe what you need. Verified suppliers answer with a delivered total, so you can compare.",
        label: "Write a request",
        page: "Requests",
      };
    if (!sum["Quotations received"])
      return {
        title: "No quotations yet",
        text: "Your request is open to suppliers. You can also ask one directly from its offer.",
        label: "Browse offers",
        page: "Discover",
      };
    return null;
  }
  if (!me.bio && me.role === "owner")
    return {
      title: "Introduce your business",
      text: "Buyers read this first. You can publish offers after you save it.",
      label: "Write a description",
      page: "Storefront",
    };
  if (!sum.Listings)
    return {
      title: "Publish your first offer",
      text: "Buyers can find you only through your offers.",
      label: "Add an offer",
      page: "Storefront",
    };
  if (!sum["Quotations sent"])
    return {
      title: "Answer a buyer's request",
      text: "Open requests are visible to every verified supplier. Send a delivered total to take part.",
      label: "See open requests",
      page: "Requests",
    };
  return null;
}
function Sales({ api, move }) {
  const board = useCommand(api, "crm_board");
  const todo = useCommand(api, "crm_tasks");
  return (
    <div className="pair">
      <section>
        <h2>Deals by stage</h2>
        <Loaded state={board} empty={({ deals }) => !deals.length && <p>No deals yet. An inquiry or a quotation opens one.</p>}>
          {({ stages, deals }) => {
            const rows = stages.map((stage) => {
              const list = deals.filter((d) => d.stage === stage);
              return { stage, count: list.length, value: list.reduce((sum, d) => sum + (d.value || 0), 0) };
            });
            const most = Math.max(...rows.map((r) => r.count));
            return (
              <>
                <table className="bars">
                  <caption>
                    {deals.length === 300 ? "The 300 newest deals only." : "Open deals, and deals closed in the last 90 days."}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Stage</th>
                      <th scope="col">Deals</th>
                      <th scope="col">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.stage}>
                        <th scope="row">
                          <StageMark stage={r.stage} />
                        </th>
                        <td>
                          <span className="bar-line">
                            {r.count}
                            <span>
                              <span className="bar-fill" style={{ width: (r.count / most) * 100 + "%" }} />
                            </span>
                          </span>
                        </td>
                        <td>{r.count && !r.value ? "Not set" : money(r.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button onClick={() => move("Pipeline")}>Open the board</button>
              </>
            );
          }}
        </Loaded>
      </section>
      <section>
        <h2>Next tasks</h2>
        <Loaded
          state={todo}
          empty={({ tasks }) =>
            !tasks.some((t) => !t.done) && (
              <>
                <p>No open tasks. Write down the next step for a deal, so it does not go quiet.</p>
                <button onClick={() => move("Tasks")}>Plan a task</button>
              </>
            )
          }
        >
          {({ tasks }) => (
            <>
              <ul className="agenda">
                {tasks
                  .filter((t) => !t.done)
                  .slice(0, 6)
                  .map((t) => (
                    <li key={t.id}>
                      {t.title}{" "}
                      <small className={t.late ? "overdue" : undefined}>
                        {t.due ? (t.late ? "Late, due " : "Due ") + day(t.due) : "No due date"}
                      </small>
                    </li>
                  ))}
              </ul>
              <button onClick={() => move("Tasks")}>See all tasks</button>
            </>
          )}
        </Loaded>
      </section>
    </div>
  );
}
export function Dashboard({ me, api, act, data, busy, move, fail }) {
  const { buyer } = rolesOf(me);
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
  const next = nextStep(me, data);
  return (
    <>
      <section aria-label="Totals">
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
      <ChosenPlan me={me} move={move} />
      <Setup api={api} act={act} busy={busy} move={move}>
        {next && (
          <section className="next">
            <h2>{next.title}</h2>
            <p>{next.text}</p>
            <button className="primary" onClick={() => move(next.page)}>
              {next.label}
            </button>
          </section>
        )}
      </Setup>
      {pagesFor(me).includes("Pipeline") && <Sales api={api} move={move} />}
      {buyer && (
        <section>
          <h2>Saved suppliers</h2>
          {!data.saved?.length && <p>Save a supplier from its offer in the marketplace. It then stays one click away.</p>}
          {data.saved?.map((s) => (
            <p key={s.id}>
              <button className="link" onClick={() => move("Discover", { ...empty, store: s.id })}>
                {s.name}
              </button>
              , {s.city}
            </p>
          ))}
        </section>
      )}
      <button disabled={busy} onClick={download}>
        Download my organization's data
      </button>
    </>
  );
}
export function Notifications({ me, api, act, busy, data, button, move, track }) {
  return (
    <>
      <section aria-label="Notifications">
        <p>Shared by your organization.</p>
        {!data.notifications?.length && <p>No notifications yet. New inquiries, quotations, orders and messages appear here.</p>}
        {data.unread > 0 &&
          data.notifications?.length > 0 &&
          button(
            "Mark all read",
            "read_notifications",
            { id: Math.max(...data.notifications.map((n) => n.id)) },
            "Marked as read",
          )}
        {data.notifications?.map((n) => {
          const { title, page } = readNotice(n, me);
          return (
            <article key={n.id} data-testid="notification">
              <h2>
                {title}
                {n.read ? "" : " · Unread"}
              </h2>
              <p>
                {n.subject} · {day(n.created)}
              </p>
              {page && (
                <button
                  onClick={() => {
                    track("notification_opened", { id: n.id });
                    move(page);
                  }}
                >
                  Open
                </button>
              )}
            </article>
          );
        })}
      </section>
      <Guidance me={me} api={api} act={act} busy={busy} />
    </>
  );
}
