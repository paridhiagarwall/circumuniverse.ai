// Every result is an estimate from the visitor's own numbers.
export function estimate({ budget, perInquiry, qualified, won, orderValue, subscription }) {
  const safe = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  const share = (n) => Math.min(100, safe(n)) / 100;
  const inquiries = safe(perInquiry) ? safe(budget) / safe(perInquiry) : 0;
  const orders = inquiries * share(qualified) * share(won);
  const revenue = orders * safe(orderValue);
  const cost = safe(budget) + safe(subscription);
  return { inquiries, leads: inquiries * share(qualified), orders, revenue, cost, perOrder: orders ? cost / orders : null };
}
// Sample quotations for one request. Freight is what changes the order.
export function sampleQuotes(quantity) {
  return [
    { name: "Supplier A", unit: 41, freight: 9800, days: 6 },
    { name: "Supplier B", unit: 44, freight: 2600, days: 4 },
    { name: "Supplier C", unit: 46.5, freight: 1200, days: 9 },
  ].map((q) => ({ ...q, goods: Math.round(q.unit * quantity), total: Math.round(q.unit * quantity) + q.freight }));
}
