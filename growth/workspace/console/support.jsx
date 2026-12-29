import { useEffect, useRef, useState } from "react";
import { Loaded, useCommand } from "../ui.jsx";
import { CloseBusiness, DownloadData, HiddenProducts, LostAuthenticator, SuspensionNotice } from "../account-help.jsx";
import { Confirm, Form, Input } from "./parts.jsx";
import { HeldListings } from "./recovery.jsx";
import { time, words } from "./text.js";
const priorities = ["low", "normal", "high", "urgent"];
export function SupportDesk({ me, api, run, busy }) {
  const [filter, setFilter] = useState({ status: "", mine: false }), [open, setOpen] = useState(null);
  const state = useCommand(api, "support_queue", filter);
  if (open) return <Ticket id={open} me={me} api={api} run={run} busy={busy} close={() => { setOpen(null); state.reload(); }} />;
  return (
    <>
      <div className="fields">
        <Input label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })} options={[{ value: "", label: "Not closed" }, "open", "answered", "closed"]} />
        <Input label="Assigned to" value={filter.mine ? "me" : ""} onChange={(e) => setFilter({ ...filter, mine: e.target.value === "me" })} options={[{ value: "", label: "Everyone" }, { value: "me", label: "Me" }]} />
      </div>
      <Loaded state={state} empty={(d) => !d.tickets.length && <p>No tickets here.</p>}>
        {(d) => d.tickets.map((t) => (
          <section key={t.id}>
            <h2>{t.subject}</h2>
            <p>{t.organization} · {words(t.status)} · {words(t.priority)} priority · {d.team.find((m) => m.id === t.assignee)?.email || "Not assigned"} · Updated {time(t.updated)}</p>
            <button onClick={() => setOpen(t.id)}>Open ticket {t.id}</button>
          </section>
        ))}
      </Loaded>
      {me.permissions.includes("listings.moderate") && <HeldListings api={api} run={run} busy={busy} />}
    </>
  );
}
function Ticket({ id, me, api, run, busy, close }) {
  const state = useCommand(api, "ticket_view", { id }), write = me.permissions.includes("support.write"), back = useRef(null);
  useEffect(() => back.current?.focus(), []);
  const act = async (action, body, message) => {
    const ok = await run(action, { id, ...body }, null, message);
    if (ok) state.reload();
    return ok;
  };
  return (
    <>
      <p><button ref={back} onClick={close}>Back to the queue</button></p>
      <Loaded state={state}>
        {({ ticket, messages, team }) => (
          <section>
            <h2>{ticket.subject}</h2>
            <p>{ticket.organization} · {ticket.email} · {words(ticket.status)} · Opened {time(ticket.created)}</p>
            {write && ticket.status !== "closed" && (
              <div className="fields">
                <Input label="Priority" value={ticket.priority} disabled={busy} options={priorities} onChange={(e) => act("ticket_priority", { priority: e.target.value }, "Priority changed")} />
                <Input label="Assigned to" value={ticket.assignee ?? ""} disabled={busy} options={[{ value: "", label: "Not assigned" }, ...team.map((m) => ({ value: m.id, label: m.email }))]}
                  onChange={(e) => act("ticket_assign", { member: e.target.value ? Number(e.target.value) : null }, "Assignment changed")} />
              </div>
            )}
            <ul className="thread" aria-label="Messages">
              {messages.map((m) => (
                <li key={m.id}>
                  <strong>{m.internal ? "Internal note" : m.staff ? "Answer" : "Customer"}</strong> · {m.author} · {time(m.at)}
                  <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
                </li>
              ))}
            </ul>
            {write && (
              <>
                {ticket.status !== "closed" && (
                  <Form label="Send answer" busy={busy} onSend={({ body }) => act("ticket_answer", { body }, "Answer sent")}>
                    <Input name="body" label="Answer to the customer" rows={4} maxLength={2000} required />
                  </Form>
                )}
                <Form label="Save note" busy={busy} onSend={({ body }) => act("ticket_note", { body }, "Note saved")}>
                  <Input name="body" label="Internal note (the customer cannot see it)" rows={2} maxLength={2000} required />
                </Form>
                {ticket.status !== "closed" && <Confirm label="Close ticket" busy={busy} question="Close this ticket? A customer reply opens it again." onConfirm={() => act("ticket_close", {}, "Ticket closed")} />}
              </>
            )}
          </section>
        )}
      </Loaded>
    </>
  );
}
export function Help({ me, data, api, run, busy }) {
  const owner = ["owner", "buyer"].includes(me.role);
  const [page, setPage] = useState(0), state = useCommand(api, "tickets_mine", { page });
  const act = async (action, body, message) => {
    const ok = await run(action, body, null, message);
    if (ok) state.reload();
    return ok;
  };
  return (
    <>
      <SuspensionNotice me={me} data={data} run={run} busy={busy} />
      <section>
        <h2>Ask for help</h2>
        <p>Your colleagues in this business can also read this ticket.</p>
        <Form label="Send" busy={busy} onSend={(values) => act("ticket_open", values, "Ticket sent")}>
          <Input name="subject" label="Subject" maxLength={160} required />
          <Input name="body" label="What happened?" rows={4} maxLength={2000} required />
        </Form>
      </section>
      <h2>Your tickets</h2>
      <Loaded state={state} empty={(d) => !d.tickets.length && page === 0 && <p>You have no tickets.</p>}>
        {(d) => (
          <>
            {d.tickets.map((t) => (
              <section key={t.id}>
                <h3>{t.subject}</h3>
                <p>{{ open: "Waiting for support", answered: "Answered", closed: "Closed" }[t.status]} · Updated {time(t.updated)}</p>
                <details>
                  <summary>Messages ({t.messages.length})</summary>
                  <ul className="thread">
                    {t.messages.map((m) => (
                      <li key={m.id}><strong>{m.staff ? "Support" : m.mine ? "You" : "Colleague"}</strong> · {time(m.at)}<p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p></li>
                    ))}
                  </ul>
                  <Form label={t.status === "closed" ? "Reply and open again" : "Reply"} busy={busy} onSend={({ body }) => act("ticket_reply", { id: t.id, body }, "Reply sent")}>
                    <Input name="body" label="Your reply" rows={3} maxLength={2000} required />
                  </Form>
                </details>
              </section>
            ))}
            <div className="chips">
              {page > 0 && <button onClick={() => setPage(page - 1)}>Newer tickets</button>}
              {d.more && <button onClick={() => setPage(page + 1)}>Older tickets</button>}
            </div>
          </>
        )}
      </Loaded>
      {me.kind === "supplier" && <HiddenProducts api={api} run={run} busy={busy} />}
      {owner && <LostAuthenticator data={data} run={run} busy={busy} />}
      <DownloadData api={api} />
      {owner && <CloseBusiness data={data} api={api} run={run} busy={busy} />}
    </>
  );
}
