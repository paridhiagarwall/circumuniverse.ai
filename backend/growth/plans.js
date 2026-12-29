// One source for plan names, prices in INR and limits. The website, the server and SQL use it.
// The server compares it with the plan_catalog table and refuses to start when they differ.
// A plan with offered: false has no approved price yet. Nobody can buy it.
export const planCatalog = {
  Free: { label: "Free", monthly: 0, annual: 0, listings: 2, seats: 2, offered: true },
  Starter: { label: "Starter", monthly: null, annual: null, listings: 8, seats: 3, offered: false },
  Pro: { label: "Growth", monthly: 1499, annual: 17988, listings: 20, seats: 5, offered: true },
  Scale: { label: "Professional", monthly: 3999, annual: 47988, listings: 100, seats: 15, offered: true },
  Enterprise: { label: "Enterprise", monthly: null, annual: null, listings: 1000, seats: 50, offered: false },
};
// Short form that older code reads: [monthly INR, live listings].
export const plans = Object.fromEntries(Object.entries(planCatalog).filter(([, p]) => p.offered).map(([code, p]) => [code, [p.monthly, p.listings]]));
export const label = (code) => planCatalog[code]?.label ?? code;
