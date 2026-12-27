import { useState } from "react";
import { Loaded, useCommand } from "../ui.jsx";
import { Confirm, Form, Input } from "./parts.jsx";
import { ResetAuthenticator } from "./recovery.jsx";
import { time, words } from "./text.js";
export function Staff({ me, api, run, busy }) {
  const state = useCommand(api, "staff_list");
  const act = async (action, body, message) => {
    const ok = await run(action, body, null, message);
    if (ok) state.reload();
    return ok;
  };
  return (
    <Loaded state={state}>
      {({ staff, invitations, roles, approval_roles, approved }) => {
        const names = Object.keys(roles).sort();
        return (
          <>
            <section>
              <h2>Invite a colleague</h2>
              <p>The invitation ends after 24 hours. The colleague must set up an authenticator app at the first sign-in.</p>
              <Invite names={names} guarded={approval_roles} busy={busy} act={act} />
              {approved.map((a) => (
                <article key={a.id}>
                  <p>{a.email} · {words(a.role)} · Approved</p>
                  <button disabled={busy} onClick={() => act("staff_invite", { email: a.email, role: a.role }, "Invitation sent")}>Send approved invitation</button>
                </article>
              ))}
              {invitations.map((i) => (
                <article key={i.id}>
                  <p>{i.email} · {words(i.role)} · Ends {time(i.expires)}</p>
                  <Confirm label="Cancel invitation" busy={busy} question={`Cancel the invitation for ${i.email}?`} onConfirm={() => act("staff_uninvite", { id: i.id }, "Invitation cancelled")} />
                </article>
              ))}
            </section>
            {staff.map((m) => (
              <section key={m.id}>
                <h2>{m.email}</h2>
                <p>{words(m.role)} · {m.disabled ? "Disabled" : "Active"} · Authenticator {m.mfa ? "set up" : "not set up"}</p>
                {m.id === me.id && <p>This is your account. Another administrator must change it.</p>}
                {m.id !== me.id && !m.disabled && (
                  <>
                    <Form label="Ask for approval" busy={busy} onSend={({ role, reason }) => act("staff_change_role", { id: m.id, role, reason }, "Approval requested. The role changes after another person approves it.")}>
                      <Input name="role" label="New role" options={names.filter((r) => r !== m.role)} />
                      <Input name="reason" label="Reason" maxLength={300} required />
                    </Form>
                    {m.mfa && <ResetAuthenticator member={m} colleague busy={busy} act={act} />}
                    <Confirm label="Disable account" busy={busy} question={`Disable ${m.email}? All sessions end now.`} onConfirm={() => act("staff_disable", { id: m.id }, "Account disabled")} />
                  </>
                )}
              </section>
            ))}
            <section>
              <h2>What each role can do</h2>
              {names.map((r) => <details key={r}><summary>{words(r)}</summary><p>{roles[r].join(", ")}</p></details>)}
            </section>
          </>
        );
      }}
    </Loaded>
  );
}
// Roles that can approve or manage staff need a second person before the invitation.
function Invite({ names, guarded, busy, act }) {
  const [role, setRole] = useState(names[0]), ask = guarded.includes(role);
  return (
    <Form label={ask ? "Ask for approval" : "Send invitation"} busy={busy} onSend={async ({ email, reason }) => {
      const ok = ask
        ? await act("approval_request", { kind: "invite_staff", detail: { email, role }, reason }, "Approval requested. Send the invitation here after another person approves it.")
        : await act("staff_invite", { email, role }, "Invitation sent");
      if (ok) setRole(names[0]);
      return ok;
    }}>
      <Input name="email" type="email" label="Email" maxLength={180} required />
      <Input name="role" label="Role" options={names} value={role} onChange={(e) => setRole(e.target.value)} />
      {ask && <Input name="reason" label="Reason (this role needs a second person)" maxLength={300} required />}
    </Form>
  );
}
