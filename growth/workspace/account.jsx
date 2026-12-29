import { Field } from "./ui.jsx";
export function AccountSecurity({ api, busy, wait, fail, tell, move, set, stopLoads, security, setSecurity, securityEpoch }) {
  return (
    <section>
      {!security ? (
        <p>Loading account security…</p>
      ) : security.recoveryCodes ? (
        <>
          <h2>Save your recovery codes</h2>
          <p>
            MFA is enabled and all sessions have been revoked. Save these codes in a secure password manager or print and store
            them safely. Each code works once. These codes are shown only once; leaving this screen clears them.
          </p>
          <ul aria-label="Recovery codes">
            {security.recoveryCodes.map((value) => (
              <li key={value}>
                <code>{value}</code>
              </li>
            ))}
          </ul>
          <button
            onClick={() => {
              set(null);
              move("Sign in");
            }}
          >
            Done, I saved my codes
          </button>
        </>
      ) : (
        <>
          <p>
            MFA: {security.enabled ? "Enabled" : "Not enabled"}
            {security.required ? " · Required for your role" : " · Optional for your role"}
          </p>
          {security.required && <p>Your role requires MFA. Disabling is unavailable.</p>}
          {security.pending && !security.secret && (
            <p>A setup is pending. Start again to get a new secret; the previous setup will be replaced.</p>
          )}
          {security.secret && (
            <>
              <h2>Add your authenticator</h2>
              <p>
                Enter this setup secret in your authenticator, or copy the URI into it. Keep both private. Setup expires after 10
                minutes. Enter a code from the new factor below.
              </p>
              <p>
                Setup secret: <code data-testid="mfa-secret">{security.secret}</code>
              </p>
              <p>
                Authenticator URI: <code>{security.uri}</code>
              </p>
            </>
          )}
          <form
            className="fields"
            key={security.secret || String(security.enabled)}
            onSubmit={async (e) => {
              e.preventDefault();
              const el = e.currentTarget;
              const body = Object.fromEntries(new FormData(el));
              const action = security.secret
                ? "mfa_enable"
                : e.nativeEvent.submitter?.value === "replace"
                  ? "mfa_start"
                  : security.enabled
                    ? "mfa_disable"
                    : "mfa_start";
              const epoch = securityEpoch.current;
              wait(true);
              fail("");
              tell("");
              try {
                const result = await api(action, body);
                if (epoch !== securityEpoch.current) return;
                el.reset();
                if (action === "mfa_enable") {
                  stopLoads();
                  setSecurity({ recoveryCodes: result.recoveryCodes });
                } else if (action === "mfa_disable") {
                  set(null);
                  move("Sign in");
                  tell("MFA disabled. All sessions revoked. Sign in again.");
                } else setSecurity({ ...security, ...result, pending: true });
              } catch (e) {
                if (epoch === securityEpoch.current)
                  fail(
                    e instanceof TypeError
                      ? "Connection interrupted. Check status before trying again if enrollment may have completed."
                      : e.message,
                  );
              } finally {
                wait(false);
              }
            }}
          >
            {
              <>
                <Field type="password" name="password" label="Current password" autoComplete="current-password" />
                {(security.secret || security.enabled) && (
                  <Field
                    name="otp"
                    label={security.secret ? "New authenticator code" : "Current authenticator code"}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    maxLength={6}
                    required={!!security.secret}
                  />
                )}
                {security.enabled && !security.secret && (
                  <Field
                    name="recoveryCode"
                    label="Recovery code · alternative to current authenticator code"
                    autoComplete="off"
                    required={false}
                  />
                )}
                {security.secret ? (
                  <button disabled={busy}>Enable MFA</button>
                ) : security.enabled ? (
                  <>
                    <button value="replace" disabled={busy}>
                      Replace authenticator
                    </button>
                    {!security.required && <button disabled={busy}>Disable MFA</button>}
                  </>
                ) : (
                  <button disabled={busy}>Start MFA setup</button>
                )}
              </>
            }
          </form>
        </>
      )}
    </section>
  );
}
export function Team({ data, form, button }) {
  return (
    <>
      <section>
        <h2>Invite a sales manager</h2>
        <p>Sales staff can publish offers, qualify leads and submit quotes. Invitations expire in 24 hours.</p>
        {form(
          "invite",
          "Invite sales manager",
          <Field name="email" type="email" label="Staff email" />,
          {},
          null,
          "Invitation saved in the private sandbox mailbox",
        )}
      </section>
      {data.invitations.map((i) => (
        <section key={i.id}>
          <h2>{i.email}</h2>
          <p>{i.revoked ? "Revoked" : i.accepted ? "Active" : Date.parse(i.expires) < Date.now() ? "Expired" : "Invited"}</p>
          {!i.revoked &&
            button("Revoke access", "revoke", { id: i.id }, "Access revoked", "Revoke this invitation and end staff sessions?")}
        </section>
      ))}
    </>
  );
}
