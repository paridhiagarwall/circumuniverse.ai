import React, { useRef, useState } from "react";
import { planCatalog, plans } from "../../backend/growth/plans.js";
import { estimate } from "./calc.js";
import { questions, solutions } from "./content.js";
import { money, Questions } from "./Home.jsx";

const Top = ({ title, children }) => (
  <section className="top">
    <div className="wrap">
      <h1>{title}</h1>
      <p className="lead">{children}</p>
    </div>
  </section>
);
const fits = { Free: "Test two listings before you pay.", Pro: "For a small maker with a steady range.", Scale: "For a wide catalogue of stock lines." };
const offered = Object.entries(planCatalog).filter(([, p]) => p.offered);
const onRequest = Object.values(planCatalog).filter((p) => !p.offered);
export function Plans({ seen, heading: Heading = "h3" }) {
  return (
    <>
      <div className="plans">
        {offered.map(([code, { label, monthly: price, annual, listings, seats }]) => (
          <article key={code}>
            <Heading className="plan-name">{label}</Heading>
            <p className="price">
              {price ? money(price) : "₹0"}
              <span> a month</span>
            </p>
            <p className="limit">
              <strong>{listings}</strong> live listings, {seats} seats
            </p>
            {annual > 0 && annual === price * 12 && <p>{money(annual)} a year, the same as 12 monthly payments.</p>}
            <p>{fits[code]}</p>
            <a className="button second" href={"/app/#/register" + (price ? "?plan=" + code : "")} onClick={() => seen("pricing_plan_selected")}>
              {price ? "Join free, then choose " + label : "Start free"}
            </a>
          </article>
        ))}
      </div>
      <p className="note">Pilot prices. Paid plans run in a test environment, so no real money is charged yet. Advertising budgets are separate.</p>
      <p className="note">
        {onRequest.map(({ label, listings, seats }) => `${label} (${listings.toLocaleString("en-IN")} live listings, ${seats} seats)`).join(" and ")} have no public price yet. Ask us through Help in your workspace.
      </p>
    </>
  );
}
export function Pricing({ seen }) {
  const rows = [
    ["Live listings", ...offered.map(([, p]) => p.listings)],
    ["Seats for your team", ...offered.map(([, p]) => p.seats)],
    ["Storefront", "Yes", "Yes", "Yes"],
    ["Inquiries and messages", "Yes", "Yes", "Yes"],
    ["Quotations and purchase orders", "Yes", "Yes", "Yes"],
    ["Lead pipeline and private notes", "Yes", "Yes", "Yes"],
    ["Sales team invitations", "Yes", "Yes", "Yes"],
    ["Dashboard and data download", "Yes", "Yes", "Yes"],
    ["Sponsored campaigns", "Separate budget", "Separate budget", "Separate budget"],
  ];
  return (
    <>
      <Top title="Pay for more listings and seats. Everything else is included.">Buyers never pay to join. Suppliers choose a plan by how many live listings and team seats they need.</Top>
      <section className="band">
        <div className="wrap">
          <Plans seen={seen} heading="h2" />
        </div>
      </section>
      <section className="band plain" aria-labelledby="compare-title">
        <div className="wrap">
          <h2 id="compare-title">Compare the plans</h2>
          <div className="scroller" tabIndex={0} role="region" aria-label="Plan comparison table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Included</th>
                  {offered.map(([code, { label }]) => (
                    <th scope="col" key={code}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, ...cells]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {cells.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>You choose monthly or annual payment in your workspace, and you see the exact amount and date before you confirm. Each supplier can try the Growth plan once for free. The trial needs no card and ends by itself.</p>
        </div>
      </section>
    </>
  );
}
export function Solutions({ seen }) {
  const [id, setId] = useState(solutions[0].id);
  const current = solutions.find((s) => s.id === id);
  return (
    <>
      <Top title="Pick your side of the order.">The same workspace serves the business that sells and the business that buys. Choose yours to see what changes.</Top>
      <section className="band">
        <div className="wrap split solutions">
          <fieldset>
            <legend>Your business</legend>
            {solutions.map((s) => (
              <label key={s.id}>
                <input
                  type="radio"
                  name="business"
                  checked={s.id === id}
                  onChange={() => {
                    setId(s.id);
                    seen("solution_selected");
                  }}
                />
                <span>{s.name}</span>
              </label>
            ))}
          </fieldset>
          <article aria-live="polite">
            <h2>{current.lead}</h2>
            <ul>
              {current.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <a className="button big" href={current.cta[1]}>
              {current.cta[0]}
            </a>
          </article>
        </div>
      </section>
    </>
  );
}
const inputs = [
  ["budget", "Advertising budget for the month (₹)", 10000],
  ["perInquiry", "What one inquiry costs you (₹)", 500],
  ["qualified", "Inquiries that are a real fit (%)", 50],
  ["won", "Real leads that become orders (%)", 20],
  ["orderValue", "Average order value (₹)", 25000],
  ["subscription", "Monthly plan (₹)", plans.Pro[0]],
];
function Calculator({ seen }) {
  const [values, setValues] = useState(Object.fromEntries(inputs.map(([key, , n]) => [key, String(n)])));
  const used = useRef(false);
  const result = estimate(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v)])));
  const figure = (n) => n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
  return (
    <section className="band" aria-labelledby="calc-title">
      <div className="wrap split even">
        <div>
          <h2 id="calc-title">Work out what a campaign must earn.</h2>
          <p>Use your own numbers. The starting values are examples, not averages from this platform.</p>
          <div className="demo-form">
            {inputs.map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min="0"
                  max={label.endsWith("(%)") ? 100 : undefined}
                  inputMode="decimal"
                  name={key}
                  value={values[key]}
                  onChange={(e) => {
                    if (!used.current) seen("roi_calculator_used");
                    used.current = true;
                    setValues({ ...values, [key]: e.target.value });
                  }}
                />
              </label>
            ))}
          </div>
        </div>
        <div className="result" aria-live="polite">
          <p className="price">
            {figure(result.orders)} <span>orders, estimated</span>
          </p>
          <dl>
            <div>
              <dt>Inquiries</dt>
              <dd>{figure(result.inquiries)}</dd>
            </div>
            <div>
              <dt>Real leads</dt>
              <dd>{figure(result.leads)}</dd>
            </div>
            <div>
              <dt>Order value</dt>
              <dd>{money(result.revenue)}</dd>
            </div>
            <div>
              <dt>Budget plus plan</dt>
              <dd>{money(result.cost)}</dd>
            </div>
            <div>
              <dt>Cost for each order</dt>
              <dd>{result.perOrder === null ? "No orders yet" : money(result.perOrder)}</dd>
            </div>
          </dl>
          <p className="note">Orders = budget ÷ cost per inquiry × fit × won. This is an estimate, not a promise. Order value is not profit.</p>
        </div>
      </div>
    </section>
  );
}
const campaign = [
  ["Request", "Choose a listing, an audience, a budget and a number of days."],
  ["Proposal", "An advertising manager reviews it and writes the placement and terms."],
  ["Approval", "You approve or cancel. No campaign starts without your approval."],
  ["Live", "The listing moves up in the marketplace and is marked as sponsored."],
  ["Report", "You see recorded spend, inquiries and how many of them you qualified."],
];
export function Advertising({ seen }) {
  return (
    <>
      <Top title="Advertising you approve before it starts.">Campaigns run inside the marketplace today. Google, Meta and LinkedIn campaigns are not connected yet.</Top>
      <section className="band plain" aria-labelledby="steps-title">
        <div className="wrap">
          <h2 id="steps-title">From request to report</h2>
          <ol className="steps">
            {campaign.map(([name, text]) => (
              <li key={name}>
                <h3>{name}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <p>Your plan does not include an advertising budget. During the pilot, spend is entered by hand and no real money moves.</p>
          <a className="button big" href="/app/#/advertising" onClick={() => seen("advertising_cta_clicked")}>
            Request a campaign
          </a>
        </div>
      </section>
      <Calculator seen={seen} />
    </>
  );
}
export function Faq() {
  return (
    <>
      <Top title="Questions before you join">Answers describe what the pilot does today.</Top>
      <section className="band">
        <div className="wrap narrow">
          <Questions items={questions} />
        </div>
      </section>
    </>
  );
}
export function About() {
  return (
    <>
      <Top title="A pilot, starting with cartons.">A carton has a clear specification, a real freight cost and many small makers. That makes it a fair test of one idea: buying gets easier when quotations can be compared.</Top>
      <section className="band">
        <div className="wrap split even">
          <div>
            <h2>Works today</h2>
            <ul className="plain-list">
              <li>Business review, storefronts and listings with photos</li>
              <li>Search, inquiries, messages and a lead pipeline</li>
              <li>Requests, quotations with revisions, and purchase orders</li>
              <li>Supplier ratings after a recorded order</li>
              <li>Sponsored listings with your approval</li>
            </ul>
          </div>
          <div>
            <h2>Not ready yet</h2>
            <ul className="plain-list">
              <li>Live payments and settlement between businesses</li>
              <li>Google, Meta and LinkedIn campaigns</li>
              <li>AI features</li>
              <li>A public support address and phone number</li>
              <li>Final legal terms</li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
export function Legal() {
  return (
    <>
      <Top title="Privacy and terms">The formal privacy policy and terms need legal approval and are not published yet. This page states how the pilot behaves now.</Top>
      <section className="band">
        <div className="wrap narrow prose">
          <h2>What is stored</h2>
          <p>Account email, a protected form of your password, your business details, and the listings, inquiries, messages, requests, quotations, orders and ratings that you create.</p>
          <h2>Who can see it</h2>
          <p>Published listings and your storefront are public. Your business email goes to a supplier only when you agree to share it with an inquiry. Trading records are visible to the two businesses involved.</p>
          <h2>This website</h2>
          <p>The website counts page visits and button clicks as daily totals. It stores no visitor name, address, device or tracking cookie. A sign-in cookie keeps you signed in. A second cookie, kept for 180 days, remembers that this browser signed in before. It protects your account when someone else guesses passwords. Your browser remembers your theme and motion choices.</p>
          <h2>Your data</h2>
          <p>Download your organization's records from the dashboard. Account deletion is not self-service yet.</p>
          <h2 id="accessibility">Accessibility</h2>
          <p>The site is built to work by keyboard, without WebGL, and with reduced motion. The footer has a button that pauses motion. It has had automated checks and keyboard checks, but no review by people who use assistive technology every day.</p>
          <h2>Terms</h2>
          <p>There are no approved terms yet, so the pilot is not open for live trade.</p>
        </div>
      </section>
    </>
  );
}
