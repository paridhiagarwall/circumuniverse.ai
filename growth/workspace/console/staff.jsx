import { Loaded, useCommand } from "../ui.jsx";
import { Confirm, Form, Input } from "./parts.jsx";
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
      {({ staff, invitations, roles }) => {
        const names = Object.keys(roles).sort();
        return (
          <>
            <section>
              <h2>Invite a colleague</h2>
              <p>The invitation ends after 24 hours. The colleague must set up an authenticator app at the first sign-in.</p>
              <Form label="Send invitation" busy={busy} onSend={({ email, role }) => act("staff_invite", { email, role }, "Invitation sent")}>
                <Input name="email" type="email" label="Email" maxLength={180} required />
                <Input name="role" label="Role" options={names} />
              </Form>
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
