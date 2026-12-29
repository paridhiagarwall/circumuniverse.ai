export const pages = [
  { name: "home", path: "/", label: "Home", title: "CircumUniverse: request, compare and order from suppliers", description: "Find reviewed suppliers, send one request for quotation, compare delivered totals and record the order. Buyers join free. Starting with packaging in Pune." },
  { name: "solutions", path: "/solutions/", label: "Solutions", title: "Solutions by business type | CircumUniverse", description: "How manufacturers, wholesalers, software companies, service firms and procurement teams use CircumUniverse for listings, inquiries and quotations." },
  { name: "advertising", path: "/advertising/", label: "Advertising", title: "Managed advertising for suppliers | CircumUniverse", description: "Request a sponsored listing campaign, approve the proposal, and see the inquiries it brings. Includes a calculator that uses your own numbers." },
  { name: "pricing", path: "/pricing/", label: "Pricing", title: "Supplier plans and listing limits | CircumUniverse", description: "Compare the Free, Growth and Professional supplier plans by price, live listings and seats. Business buyers join free. Advertising is billed separately." },
  { name: "faq", path: "/faq/", label: "Questions", title: "Questions about joining and selling | CircumUniverse", description: "Who can join, how business review works, what you can list, how quotations and orders work, and what advertising and cancellation mean today." },
  { name: "about", path: "/about/", label: "About", title: "About the CircumUniverse pilot", description: "CircumUniverse is a pilot for business buying and selling in India. It starts with packaging in Pune. See what works today and what is not ready yet." },
  { name: "legal", path: "/legal/", label: "Privacy and terms", title: "Privacy and terms status | CircumUniverse", description: "What data the CircumUniverse pilot stores, who can see it, how to download it, and the status of the formal privacy policy and terms." },
];
export const questions = [
  ["Who can join?", "Businesses that sell products, software or services, and businesses that buy them. An administrator reviews each business before it can trade."],
  ["What does business review check?", "You confirm your email and give a registry reference. An administrator checks it, then approves the business or returns it with a reason. It is not a quality or credit rating."],
  ["What does it cost?", "Buyers join free. Suppliers start free with two live listings. Paid plans raise the limits for listings and team seats. The pricing page shows the current plans."],
  ["Can I list software and services?", "Yes. A listing can be a physical product, a digital product, SaaS or a service. Each has a price, a minimum and its own details."],
  ["How do quotations work?", "A buyer sends one request with a quantity. Suppliers reply with a delivered total, freight and terms, and can revise a quotation while the request is open. The buyer accepts one, and that creates a purchase order."],
  ["Do you take payment for orders?", "No. Buyer and supplier settle payment and delivery directly. The purchase order is a shared record."],
  ["How does advertising work?", "A supplier requests a sponsored listing with a budget and an audience. Our team sends a proposal. Nothing starts until the supplier approves it. We do not promise a number of inquiries."],
  ["Is the advertising budget part of my plan?", "No. The plan pays for the workspace. An advertising budget is a separate amount that you set for each campaign."],
  ["Can I cancel a paid plan?", "Paid plans run in a test environment during the pilot, so no real money is charged. The cancellation and refund policy must be final before live payments start."],
  ["Who can read my inquiries and messages?", "Only the buyer and the supplier in that conversation. Your private lead notes are visible to your own team only."],
  ["Can I take my data out?", "Yes. The dashboard downloads your organization's listings, inquiries, requests, quotations and orders as one file."],
];
const sell = ["Register", "/app/#/register"];
const buy = ["Explore the marketplace", "/app/#/discover"];
export const solutions = [
  { id: "manufacturers", name: "Manufacturers", lead: "Answer requests with a delivered price.", points: ["List what you make with a minimum quantity", "Quote freight and terms next to the total", "Revise a quotation while the request is open"], cta: sell },
  { id: "wholesalers", name: "Wholesalers", lead: "Put stock lines where buyers search.", points: ["Up to 100 live listings on the Professional plan", "One photo, price and minimum per line", "Edit a price once and every buyer sees it"], cta: sell },
  { id: "distributors", name: "Distributors", lead: "Keep every inquiry with its owner.", points: ["Invite sales staff to the same workspace", "Move each lead from new to won or lost", "Keep private notes that buyers never see"], cta: sell },
  { id: "retailers", name: "Retailers", lead: "Buy in bulk without chasing prices.", points: ["Search by product, supplier or city", "Send one request to all approved suppliers", "Save the suppliers you want to use again"], cta: buy },
  { id: "software", name: "Software companies", lead: "List a product, receive demo requests.", points: ["A SaaS listing has its own demo request", "Licence terms sit on the listing", "Reply to each request in one conversation"], cta: sell },
  { id: "saas", name: "SaaS providers", lead: "Reach businesses that already buy here.", points: ["Appear next to the goods that buyers source", "See how many demo requests you qualified", "Start free with two listings"], cta: sell },
  { id: "services", name: "Service businesses", lead: "Describe the work and quote the job.", points: ["Publish a service with a starting price", "Quote each request on its own terms", "Collect a rating after a recorded order"], cta: sell },
  { id: "procurement", name: "Procurement teams", lead: "Compare totals, then keep the record.", points: ["Quotations sort by delivered total", "Each revision is numbered", "Accepted quotations become purchase orders"], cta: buy },
];
