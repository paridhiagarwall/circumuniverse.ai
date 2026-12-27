import { BillingSubject } from "./console/recovery.jsx";
import { reviewNotice } from "./common.js";
import { Field, day } from "./ui.jsx";
export function ReviewHistory({ checkout, admin, form }) {
  const reviewRequests = (checkout?.requests || []).slice(0, 25);
  return (
    <section aria-label="Billing review requests">
      <h2>{admin ? "Pending billing reviews · oldest 25" : "Billing review requests · pending first"}</h2>
      <p>{reviewNotice}</p>
      {!reviewRequests.length && <p>No billing review requests.</p>}
      {reviewRequests.map((request) => (
        <article key={request.id} data-testid="billing-review-request" data-review-id={request.id}>
          <h3>
            {request.kind === "refund" ? "Refund review" : "Cancellation review"} ·{" "}
            {request.state === "reviewed" ? "Reviewed" : "Pending"}
          </h3>
          {admin && <BillingSubject request={request} />}
          <p>Reason: {request.reason}</p>
          <p>Note: {request.review_note || "Awaiting review"}</p>
          <p>
            Requested: {day(request.created)}
            {request.reviewed ? " · Reviewed: " + day(request.reviewed) : ""}
          </p>
          {admin &&
            request.state === "pending" &&
            form(
              "provider_review_decide",
              "Record review only",
              <Field name="note" label="Review note" maxLength={300} />,
              { id: request.id },
              null,
              "Review recorded only; no financial change executed",
            )}
        </article>
      ))}
    </section>
  );
}
