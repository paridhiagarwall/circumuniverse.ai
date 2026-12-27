import { fixtureOtp } from "./fixture-mail.js";
// Synthetic history for a newly seeded local sandbox. Run once.
import "./db.js";
const password = process.env.DEMO_PASSWORD;
if (!password) throw Error("DEMO_PASSWORD required");
async function session(role) {
  let cookie = "";
  const send = async (path, body) => {
    const res = await fetch(
      (process.env.GROWTH_URL || "http://127.0.0.1:4317") + "/v1/" + path,
      {
        method: body ? "POST" : "GET",
        body: JSON.stringify(body),
        headers: {
          cookie,
          "Content-Type": "application/json",
          "X-Workspace": "growth",
        },
      },
    );
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    if (!res.ok) throw Error(path + " failed " + res.status);
    return res.json();
  };
  await send("login", {
    email: role + "@example.test",
    password,
    otp: ["admin", "ads"].includes(role)
      ? await fixtureOtp(role + "@example.test")
      : undefined,
  });
  return send;
}
const vendor = await session("vendor"),
  buyer = await session("procurement"),
  packaging = await session("packaging"),
  ads = await session("ads");
const state = await vendor("state");
const listing = state.mine.find((l) => l.category === "SaaS").id;
await vendor("billing", { plan: "Pro", revision: 0 });
const campaign = await vendor("campaign", {
  listing,
  objective: "Book monitoring demos",
  audience: "Factories in Gujarat",
  budget: 2500,
  days: 7,
});
await ads("advance", {
  ...campaign,
  status: "proposed",
  proposal: "Feature software in discovery for one week",
  version: 1,
});
await vendor("advance", { ...campaign, status: "approved", version: 2 });
await ads("advance", { ...campaign, status: "active", version: 3 });
const lead = await buyer("lead", {
  consent: true,
  listing,
  campaign: campaign.id,
  note: "Show shift reports across both assembly lines.",
});
await vendor("qualify", lead);
await ads("advance", { ...campaign, status: "completed", spend: 1800, version: 4 });
const rfq = await buyer("rfq", {
  title: "5-ply cartons, delivered to Surat",
  qty: 500,
});
const quote = await packaging("quote", {
  request: rfq.id,
  total: 21500,
  terms: "Includes freight, dispatch in 7 days",
  days: 14,
});
await buyer("accept", quote);
await buyer("rfq", { title: "Quarterly machine alignment, Surat", qty: 4 });
for (const send of [buyer, packaging, ads, vendor]) await send("logout", {});
console.log("Synthetic history created");
