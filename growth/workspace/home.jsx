import { noFilter as empty, rolesOf } from "./common.js";
import { day, money } from "./ui.jsx";
export function Dashboard({ me, api, data, busy, move, fail }) {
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
  return (
    <>
      <button disabled={busy} onClick={download}>
        Download my organization's data
      </button>
      {buyer && data.saved?.length > 0 && (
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
    </>
  );
}
export function Notifications({ data, button, move }) {
  return (
    <section aria-label="Notifications">
      <p>Shared by your organization.</p>
      {!data.notifications?.length && <p>No notifications yet.</p>}
      {data.unread > 0 &&
        data.notifications?.length > 0 &&
        button("Mark all read", "read_notifications", { id: Math.max(...data.notifications.map((n) => n.id)) }, "Marked as read")}
      {data.notifications?.map((n) => (
        <article key={n.id} data-testid="notification">
          <h3>
            {
              {
                inquiry: "New inquiry",
                quote: "New quotation",
                order: "Quotation accepted",
                message: "New message",
              }[n.kind]
            }
            {n.read ? "" : " · Unread"}
          </h3>
          <p>
            {n.subject} · {day(n.created)}
          </p>
          <button onClick={() => move({ inquiry: "Leads", quote: "Requests", order: "Orders", message: "Leads" }[n.kind])}>
            Open
          </button>
        </article>
      ))}
    </section>
  );
}
