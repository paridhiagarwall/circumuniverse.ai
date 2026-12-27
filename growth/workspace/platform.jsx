import { ReviewHistory } from "./billing-reviews.jsx";
import { providerMode } from "./common.js";
import { Field, day, money } from "./ui.jsx";
export function Review({ data, busy, load, filter, form, button }) {
  const { checkout } = data;
  return (
    <>
      {providerMode(checkout) && (
        <>
          <button disabled={busy} onClick={() => load(filter)}>
            Refresh billing reviews
          </button>
          <ReviewHistory checkout={checkout} form={form} admin />
          <section aria-label="Refunds to review">
            <h2>Refunds to review</h2>
            <p>These refunds were made at the payment provider. Your decision changes access only. It does not send money.</p>
            {!checkout.refunds?.length && <p>No refunds are waiting.</p>}
            {checkout.refunds?.map((r) => (
              <article key={r.payment_id}>
                <h3>{r.name}</h3>
                <p>
                  {money(Number(r.refundedminor) / 100)} of {money(Number(r.paidminor) / 100)} refunded · Seen {day(r.observed)}
                </p>
                {form(
                  "refund_decide",
                  "Record decision",
                  <>
                    <Field
                      name="decision"
                      label="Access for the refunded period"
                      options={[
                        { value: "kept", label: "Keep access" },
                        { value: "ended", label: "End access now" },
                      ]}
                    />
                    <Field name="note" label="Reason" maxLength={300} />
                  </>,
                  { payment: r.payment_id },
                  null,
                  "Decision recorded",
                )}
              </article>
            ))}
          </section>
        </>
      )}
      {data.organizations.map((o) => (
        <section key={o.id}>
          <h2>{o.name}</h2>
          <p>
            {o.city} · {o.kind} · {o.plan} · {o.status}
          </p>
          {o.evidence && <p>Registry reference · {o.evidence}</p>}
          {o.status === "verified" &&
            button(
              "Suspend business",
              "suspend",
              { id: o.id },
              "Business suspended",
              "Suspend " + o.name + "? Its listings leave the marketplace.",
            )}
          {o.status === "suspended" && button("Restore business", "restore", { id: o.id }, "Business restored")}
          {o.status === "pending" &&
            form("reject", "Return for correction", <Field name="reason" label="Reason for return" />, {
              id: o.id,
              version: o.version,
            })}
          {o.status === "pending" && !o.confirmed && <p>Waiting for email confirmation</p>}
          {o.status === "pending" &&
            o.confirmed &&
            button("Verify business", "verify", { id: o.id, version: o.version }, "Business verified")}
        </section>
      ))}
    </>
  );
}
export function Audit({ data }) {
  return (
    <>
      <section>
        <h2>Website, last 30 days</h2>
        <p>Counts of actions, not people. No visitor is identified.</p>
        {data.site.length ? (
          <ul>
            {data.site.map((s) => (
              <li key={s.name}>
                {s.name.replaceAll("_", " ")}: {s.total}
              </li>
            ))}
          </ul>
        ) : (
          <p>No visits recorded yet.</p>
        )}
      </section>
      {data.events.map((e) => (
        <p key={e.id}>
          {day(e.created)} · Member {e.actor} · Organization {e.org} · {e.action} #{e.target}
        </p>
      ))}
    </>
  );
}
