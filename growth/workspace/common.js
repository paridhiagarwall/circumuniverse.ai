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
export const openIntent = (checkout) =>
  Boolean(checkout.intents?.some((i) => ["queued", "working", "ready", "uncertain"].includes(i.state)));
export const past = (date) => Date.parse(date) <= Date.now();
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
// The plan from the pricing page waits on this device until the business is approved.
export const chosenPlan = {
  get: () => recall("cu-plan"),
  set: (plan) => remember("cu-plan", plan),
};
export const stageNames = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  quoted: "Quoted",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
// The server speaks to an owner about plans. Other staff cannot open Membership.
export const forReader = (message, me) =>
  me && me.role !== "owner"
    ? message.replace("Upgrade in Membership.", "Ask the owner of your business for a larger plan.")
    : message;
// The address of the registration in this tab. It fills the next form and is never stored.
export const newAccount = { email: "" };
// Unsaved work on the page. The person decides before it is lost.
let unsaved = false;
const warn = (e) => e.preventDefault();
export const draft = {
  set(value) {
    unsaved = value;
    (value ? addEventListener : removeEventListener)("beforeunload", warn);
  },
  leave() {
    if (unsaved && !window.confirm("Leave without saving? Your changes will be lost.")) return false;
    draft.set(false);
    return true;
  },
};
export const readProblem = (e) => (e instanceof TypeError ? "Could not connect. Check your connection and try again." : e.message);
// The text for a command that failed. The page has read the record again before this shows.
export function problem(e) {
  if (e instanceof TypeError) return "Connection interrupted. Retry the same form to check your submission.";
  return e.message.startsWith("Unavailable or already updated")
    ? "This changed after you opened it, or it is no longer available. The page now shows the latest version. Check it and try again."
    : e.message;
}
export function whyClosed(me, page) {
  if (me.kind !== "platform" && me.status !== "verified") return page + " opens after your business is verified.";
  return page + " is not part of your account. Your role is " + me.role + ".";
}
