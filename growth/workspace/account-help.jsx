import { useState } from "react";
import { Loaded, day, useCommand } from "./ui.jsx";
import { Confirm, Form, Input } from "./console/parts.jsx";
// The owner and the staff of a suspended business see why, and what they can still do.
// Pass move to show the button that opens Help. The Help page itself leaves it out.
export function SuspensionNotice({ me, data, run, busy, move }) {
  const suspension = data.account?.suspension;
  if (me?.status !== "suspended" || !suspension) return null;
  const open = (data.checkout?.intents || []).filter((i) => ["ready", "closed"].includes(i.state));
  const asked = (id) => (data.checkout?.requests || []).some((r) => r.intent === id && r.kind === "cancellation" && r.state === "pending");
  return (
    <section aria-label="Your business is suspended">
      <h2>Your business is suspended</h2>
      <p>Reason: {suspension.reason || "Not recorded. Ask support for the reason."}</p>
      <p>{suspension.since && `Since ${day(suspension.since)}. `}You cannot buy or sell now. You can ask for a review, download your data and ask to end your subscription.</p>
      {move && <button onClick={() => move("Help")}>Open Help to ask for a review</button>}
      {open.map((i) => asked(i.id) ? <p key={i.id}>You asked to cancel the {i.plan} subscription. Support reviews it.</p> : (
        <Form key={i.id} label={`Ask to cancel the ${i.plan} subscription`} busy={busy} onSend={({ reason }) => run("provider_review_request", { kind: "cancellation", intent: i.id, reason }, null, "Cancellation requested")}>
          <p>The request alone does not stop renewals. Support reviews it first.</p>
          <Input name="reason" label="Reason for the cancellation" maxLength={300} required />
        </Form>
      ))}
    </section>
  );
}
export function HiddenProducts({ api, run, busy }) {
  const state = useCommand(api, "hidden_products");
  return (
    <section aria-label="Products hidden by staff">
      <h2>Products hidden by staff</h2>
      <Loaded state={state} empty={(d) => !d.products.length && <p>Staff hid none of your products.</p>}>
        {(d) => d.products.map((p) => (
          <article key={p.id}>
            <h3>{p.title}</h3>
            <p>Reason: {p.reason || "Not recorded"}</p>
            {p.asked ? <p>You asked for a review on {day(p.asked)}. The answer appears in your tickets.</p> : (
              <Form label="Ask for a review" busy={busy} onSend={async ({ body }) => {
                const ok = await run("listing_review_ask", { id: p.id, body }, null, "Review requested");
                if (ok) state.reload();
                return ok;
              }}>
                <Input name="body" label={`Why should buyers see ${p.title} again?`} rows={3} maxLength={2000} required />
              </Form>
            )}
          </article>
        ))}
      </Loaded>
    </section>
  );
}
export function LostAuthenticator({ data, run, busy }) {
  const members = (data.invitations || []).filter((i) => i.accepted && !i.revoked);
  return (
    <section>
      <h2>Lost authenticator</h2>
      <p>First try a recovery code at sign-in. If a colleague has no codes left, ask for a reset here. Two staff members check the request.</p>
      {members.length > 0 && (
        <Form label="Ask for a reset" busy={busy} onSend={({ member, body }) => run("authenticator_reset_ask", { member: Number(member), body }, null, "Request sent. Follow it in your tickets.")}>
          <Input name="member" label="Colleague" options={members.map((i) => ({ value: i.accepted, label: i.email }))} />
          <Input name="body" label="What happened?" rows={3} maxLength={2000} required />
        </Form>
      )}
      <p>If you lose your own authenticator, support calls your business on the number in the public business register before a reset.</p>
    </section>
  );
}
export function DownloadData({ api }) {
  const [state, set] = useState({ working: false, error: "", done: false });
  async function download() {
    set({ working: true, error: "", done: false });
    try {
      const { more, ...file } = await api("export", {});
      // Long lists come in pages. The file is complete only after the last page.
      for (let [section, start] of Object.entries(more))
        while (start !== undefined) {
          const next = await api("export", { section, start });
          file[section].push(...next[section]);
          start = next.more[section];
        }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
      link.download = "circumuniverse-data.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      set({ working: false, error: "", done: true });
    } catch (e) {
      set({ working: false, error: e.message, done: false });
    }
  }
  return (
    <section>
      <h2>Download your data</h2>
      <p>The file holds the records of your business. It also names what is left out, and why.</p>
      <button disabled={state.working} onClick={download}>{state.working ? "Preparing the file…" : "Download data"}</button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.done && <p role="status">The download is ready.</p>}
    </section>
  );
}
export function CloseBusiness({ data, api, run, busy }) {
  const closure = data.account?.closure;
  if (closure?.state === "requested")
    return (
      <section>
        <h2>Close your business account</h2>
        <p>You asked to close this account on {day(closure.created)}. Your reference is closure {closure.id}. Two staff members check it. Until then nothing changes.</p>
        <p>After the closure you cannot sign in, so download your data now.</p>
        <Confirm label="Withdraw the request" busy={busy} question="Keep your account open?" onConfirm={() => run("closure_withdraw", {}, null, "Request withdrawn")} />
      </section>
    );
  return (
    <section>
      <h2>Close your business account</h2>
      {closure?.state === "declined" && <p>Support declined your request on {day(closure.decided)}: {closure.note}</p>}
      <details>
        <summary>See what happens, then ask to close</summary>
        <Terms api={api} />
        <Form label="Ask to close the account" busy={busy} onSend={({ reason }) => run("closure_request", { reason }, null, "Closure requested")}>
          <Input name="reason" label="Why do you want to close it?" maxLength={300} required />
          <label className="consent"><input type="checkbox" name="understood" required /> I downloaded my data and I understand what is kept</label>
        </Form>
      </details>
    </section>
  );
}
function Terms({ api }) {
  const state = useCommand(api, "closure_terms");
  return (
    <Loaded state={state}>
      {(t) => (
        <>
          <h3>What ends</h3>
          <ul>{t.ends.map((line) => <li key={line}>{line}</li>)}</ul>
          <h3>What we keep, and why</h3>
          <ul>{t.kept.map((k) => <li key={k.records}>{k.records}: {k.why}</li>)}</ul>
          <p>{t.period}</p>
          <h3>What we remove</h3>
          <p>{t.erased}</p>
        </>
      )}
    </Loaded>
  );
}
