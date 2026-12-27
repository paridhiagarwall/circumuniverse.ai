import { Field } from "./ui.jsx";
export function Auth({ page, form, move }) {
  return (
    <section className="auth">
      {form(
        page === "Register" ? "register" : "login",
        page,
        <>
          {page === "Register" && (
            <>
              <Field name="kind" label="Business type" options={["buyer", "supplier"]} />
              <Field name="name" label="Organization" maxLength={80} />
              <Field name="city" label="City" maxLength={60} />
              <Field name="evidence" label="Business registry reference (synthetic only)" maxLength={160} />
            </>
          )}
          <Field type="email" label="Business email" name="email" />
          <Field
            type="password"
            name="password"
            autoComplete={page === "Register" ? "new-password" : "current-password"}
            label="Password · 12 characters minimum"
            minLength={12}
          />
          {page === "Sign in" && (
            <>
              <Field
                name="otp"
                label="Authenticator code · required when MFA is enabled unless using a recovery code"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                required={false}
              />
              <Field
                name="recoveryCode"
                label="Recovery code · use instead of authenticator code"
                autoComplete="off"
                required={false}
              />
            </>
          )}
        </>,
        {},
        "Discover",
        page === "Register" ? "Registered. Your business is pending review." : "Signed in",
      )}
      {page === "Sign in" && (
        <button className="plain" onClick={() => move("Join team")}>
          Join team
        </button>
      )}
      {page === "Sign in" && (
        <button className="plain" onClick={() => move("Recover")}>
          Forgot password?
        </button>
      )}
    </section>
  );
}
export function Recover({ form, move }) {
  return (
    <section className="auth">
      <p>Use your registered address. This sandbox writes a private reset message to its local mailbox.</p>
      {form(
        "recover",
        "Request reset",
        <Field name="email" type="email" label="Business email" />,
        {},
        "Reset password",
        "If the account exists, a reset message is available for 15 minutes.",
      )}
      <button className="plain" onClick={() => move("Reset password")}>
        I have a reset token
      </button>
    </section>
  );
}
export function ResetPassword({ form }) {
  return (
    <section className="auth">
      {form(
        "reset",
        "Set new password",
        <>
          <Field name="token" label="Reset token" autoComplete="off" />
          <Field
            type="password"
            label="New password · 12 characters minimum"
            minLength={12}
            name="password"
            autoComplete="new-password"
          />
        </>,
        {},
        "Sign in",
        "Password changed. Sign in again.",
      )}
    </section>
  );
}
export function JoinTeam({ form }) {
  return (
    <section className="auth">
      {form(
        "join",
        "Accept invitation",
        <>
          <Field name="email" type="email" label="Invited email" />
          <Field name="token" label="Invitation token" />
          <Field name="password" type="password" label="New password · 12 characters minimum" minLength={12} />
        </>,
        {},
        "Sign in",
        "Invitation accepted. Sign in with your new password.",
      )}
    </section>
  );
}
