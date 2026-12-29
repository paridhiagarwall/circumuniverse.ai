import { Loaded, money, useCommand } from "../ui.jsx";
import { ReviewDocuments } from "../evidence.jsx";
import { Form, Input } from "./parts.jsx";
import { identity, time, waited, words } from "./text.js";
const labels = (names) => names.map((value) => ({ value, label: identity[value] }));
// A second person decides. The member then needs the password and sets up a new authenticator.
export function ResetAuthenticator({ member, colleague, busy, act }) {
  return (
    <details>
      <summary>Reset the authenticator of {member.email}</summary>
      <p>Do this only when the member lost the authenticator and the recovery codes. All sessions end. The next sign-in shows a new setup key for 24 hours.</p>
      <Form label="Ask for a reset" busy={busy} onSend={({ reason, ...detail }) => act("approval_request", { kind: "reset_mfa", target: member.id, detail, reason }, "Approval requested. Another person must decide.")}>
        <Input name="identity" label="How did you check the identity?" options={labels(colleague ? ["known_person"] : ["signed_in_owner", "registry_callback"])} />
        {!colleague && <Input name="ticket" label="Ticket number (needed when the owner asked)" inputMode="numeric" pattern="[0-9]{1,9}" />}
        <Input name="reason" label="Who asked, when, and what you checked" maxLength={300} required />
      </Form>
    </details>
  );
}
export function Closures({ api, busy, act }) {
  const state = useCommand(api, "closures_list");
  const send = async (...command) => {
    const ok = await act(...command);
    if (ok) state.reload();
    return ok;
  };
  const ask = (kind, c) => ({ reason }) => send("approval_request", { kind, target: c.org, reason }, "Approval requested. Another person must decide.");
  return (
    <section aria-label="Closure requests">
      <h2>Closure requests</h2>
      <Loaded state={state} empty={(d) => !d.closures.length && <p>No business asked to close.</p>}>
        {(d) => d.closures.map((c) => (
          <article key={c.id}>
            <h3>{c.business}</h3>
            <p>{c.state === "closed" ? "Closed " + time(c.decided) : `Asked ${time(c.created)} · Waiting ${waited(c.created)}`} · {c.orders} orders</p>
            <p>Reason: {c.reason}</p>
            {c.waiting && <p>{words(c.waiting)} waits for a second person.</p>}
            {!c.waiting && c.state === "requested" && (
              <>
                {c.billing_open ? <p>The subscription is still open at the payment provider. End it there first.</p> : (
                  <Form label="Ask to close" busy={busy} onSend={ask("close_business", c)}>
                    <Input name="reason" label="What did you check?" maxLength={300} required />
                  </Form>
                )}
                <Form label="Decline" busy={busy} onSend={({ reason }) => send("closure_decline", { id: c.id, reason }, "Request declined")}>
                  <Input name="reason" label="Reason for the owner" maxLength={300} required />
                </Form>
              </>
            )}
            {!c.waiting && c.state === "closed" && (
              <Form label="Ask to remove personal data" busy={busy} onSend={ask("erase_members", c)}>
                <p>This replaces the email address and password of every member. Nobody can undo it.</p>
                <Input name="reason" label="Reason" maxLength={300} required />
              </Form>
            )}
          </article>
        ))}
      </Loaded>
    </section>
  );
}
export function HeldListings({ api, run, busy }) {
  const state = useCommand(api, "held_listings");
  return (
    <section aria-label="Hidden products">
      <h2>Hidden products</h2>
      <Loaded state={state} empty={(d) => !d.listings.length && <p>Staff hid no product.</p>}>
        {(d) => d.listings.map((l) => (
          <article key={l.id}>
            <h3>{l.title}</h3>
            <p>{l.business} · Reason: {l.reason || "Not recorded"}</p>
            {l.ticket ? <p>The supplier asked for a review in ticket {l.ticket}, {time(l.asked)}: {l.request}</p> : <p>The supplier did not ask for a review.</p>}
            <button disabled={busy} onClick={async () => { if (await run("listing_show", { id: l.id }, null, "Product shown again")) state.reload(); }}>Show {l.title} again</button>
          </article>
        ))}
      </Loaded>
    </section>
  );
}
// For the Review page. The server sends waiting businesses first, the oldest on top.
export function BusinessReviews({ api, data, run, busy }) {
  const waiting = data.organizations.filter((o) => o.status === "pending").length;
  return (
    <>
      <p>{waiting === 0 ? "No business is waiting for a review." : `${waiting === 100 ? "100 or more" : waiting} waiting for a review, the oldest first.`}</p>
      {data.organizations.map((o) => (
        <section key={o.id}>
          <h2>{o.name}</h2>
          <p>{o.city} · {o.kind} · {o.plan} · {o.status}</p>
          {o.evidence && <p>Registry reference · {o.evidence}</p>}
          {o.status === "pending" && <ReviewDocuments api={api} org={o.id} name={o.name} />}
          {o.status === "pending" && (
            <>
              {o.submitted && <p>Waiting {waited(o.submitted)}, since {time(o.submitted)}</p>}
              <Form label="Return for correction" busy={busy} onSend={({ reason }) => run("reject", { id: o.id, version: o.version, reason }, null, "Returned for correction")}>
                <Input name="reason" label="Reason for return" maxLength={300} required />
              </Form>
              {o.confirmed ? <button disabled={busy} onClick={() => run("verify", { id: o.id, version: o.version }, null, "Business verified")}>Verify business</button> : <p>Waiting for email confirmation</p>}
            </>
          )}
          {o.status === "verified" && (
            <details>
              <summary>Suspend {o.name}</summary>
              <Form label="Suspend business" busy={busy} onSend={({ reason }) => run("suspend", { id: o.id, reason }, null, "Business suspended")}>
                <p>Its listings leave the marketplace. The owner sees this reason.</p>
                <Input name="reason" label="Reason for the owner" maxLength={300} required />
              </Form>
            </details>
          )}
          {o.status === "suspended" && (
            <>
              <p>Reason: {o.suspension_reason || "Not recorded"}</p>
              <button disabled={busy} onClick={() => run("restore", { id: o.id }, null, "Business restored")}>Restore business</button>
            </>
          )}
        </section>
      ))}
    </>
  );
}
// For a billing review card: which business, plan and payment.
export function BillingSubject({ request }) {
  return (
    <p>
      {request.business} · {request.plan} plan · {request.payment ? `Payment ${request.payment.id}, ${money(request.payment.amountminor / 100)}` : "No payment recorded"}
    </p>
  );
}
