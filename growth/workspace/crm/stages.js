// Mirrors guard_deal in the database, which has the final say.
const all = ["new", "contacted", "qualified", "quoted", "negotiation", "won", "lost"];
export const targets = (stage) => (stage === "won" ? [] : stage === "lost" ? ["contacted"] : all.filter((s) => s !== stage));
export const priorities = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
];
export const sources = {
  inquiry: "Marketplace inquiry",
  demo: "Demo request",
  campaign: "Sponsored listing",
  rfq: "Request for quotation",
  manual: "Added by hand",
};
export const total = (deals) => deals.reduce((sum, deal) => sum + (deal.value || 0), 0);
export const localDay = (date = new Date()) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
