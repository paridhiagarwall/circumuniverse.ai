export const categories = ["Physical", "Digital", "SaaS", "Service"];
export const noFilter = { q: "", category: "", page: 0, store: 0 };
// Hides controls that the server would refuse. The server still checks every command.
export function rolesOf(me) {
  const verified = me?.status === "verified";
  return {
    verified,
    owner: me?.role === "owner",
    buyer: me?.kind === "buyer" && verified,
    seller: me?.kind === "supplier",
    admin: me?.role === "admin",
    ads: me?.role === "ads",
  };
}
export const providerMode = (checkout) => ["provider_fixture", "razorpay_test"].includes(checkout?.mode);
export const reviewNotice =
  "Requests and reviews alone do NOT stop renewals, issue refunds or change paid access. Cancellation and refund execution is disabled.";
// Storage can be blocked. Then a choice lasts until the page closes.
export function recall(key, fallback = null) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function remember(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Nothing to do. */
  }
}
export const stageNames = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  quoted: "Quoted",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
