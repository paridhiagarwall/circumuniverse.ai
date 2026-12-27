import React, { useRef, useState } from "react";
import { Stage } from "./Stage.jsx";
import { sampleQuotes } from "./calc.js";
import { questions } from "./content.js";
import { Plans } from "./Pages.jsx";

export const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const story = [
  ["scattered", "Buying is scattered.", "Supplier names sit in phones. Prices sit in chats. The final order sits in someone's memory."],
  ["joined", "Bring both sides to one place.", "An administrator reviews every business before it can trade. Buyers then search by product, supplier or city."],
  ["quoted", "Ask once. Compare every reply.", "One request reaches the approved suppliers. Each one answers with a delivered total, freight and terms."],
  ["ordered", "Accept one. The order is recorded.", "The accepted quotation becomes a purchase order that buyer and supplier both see."],
];
const kinds = [
  ["Physical", "Physical goods", "Cartons, components, materials and stock lines, each with a price and a minimum quantity."],
  ["SaaS", "SaaS", "Subscription software. Buyers send a demo request from the listing."],
  ["Digital", "Digital products", "Licences, files and templates, with the terms on the listing."],
  ["Service", "Services", "Printing, maintenance, design or consulting, quoted job by job."],
];
const stages = [
  ["New", "The inquiry arrives with the buyer's message and business email."],
  ["Contacted", "You reply in the same conversation. The buyer gets a notification."],
  ["Quoted", "You send a delivered total with freight, terms and an expiry date."],
  ["Negotiation", "You revise the quotation. The buyer sees which revision is current."],
  ["Won", "The buyer accepts, and the purchase order is recorded."],
];

function QuoteDemo({ seen }) {
  const [quantity, setQuantity] = useState(1000);
  const [accepted, setAccepted] = useState(null);
  const started = useRef(false);
  const quotes = sampleQuotes(quantity).sort((a, b) => a.total - b.total);
  const longest = Math.max(...quotes.map((q) => q.total));
  const lowestUnit = quotes.toSorted((a, b) => a.unit - b.unit)[0];
  return (
    <section className="band quote-demo" aria-labelledby="demo-title">
      <div className="wrap split">
        <div>
          <h2 id="demo-title">The lowest unit price is not always the lowest total.</h2>
          <p>Change the quantity and watch freight reorder the quotations. This is how requests are compared in the workspace.</p>
          <label className="range">
            Cartons needed
            <output>{quantity.toLocaleString("en-IN")}</output>
            <input
              type="range"
              min="250"
              max="5000"
              step="250"
              value={quantity}
              onChange={(e) => {
                if (!started.current) seen("product_demo_started");
                started.current = true;
                setAccepted(null);
                setQuantity(Number(e.target.value));
              }}
            />
          </label>
          <p className="note">Sample data. These suppliers and prices are made up for this demonstration.</p>
        </div>
        <div>
          <ol className="quotes">
            {quotes.map((q) => (
              <li key={q.name} className={accepted === q.name ? "accepted" : undefined}>
                <div className="quote-line">
                  <strong>{q.name}</strong>
                  <span>
                    ₹{q.unit} each{q === lowestUnit ? ", lowest unit price" : ""}
                  </span>
                  <b>{money(q.total)}</b>
                </div>
                <div className="bar" aria-hidden="true">
                  <i style={{ transform: `scaleX(${q.goods / longest})` }} />
                  <i className="freight" style={{ left: (q.goods / longest) * 100 + "%", transform: `scaleX(${q.freight / longest})` }} />
                </div>
                <div className="quote-line">
                  <span>
                    {money(q.freight)} freight, {q.days} days
                  </span>
                  <button
                    className="quiet"
                    aria-label={"Accept sample quotation from " + q.name}
                    onClick={() => {
                      setAccepted(q.name);
                      seen("product_demo_completed");
                    }}
                  >
                    Accept
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <p className="key" aria-hidden="true">
            <i /> Goods <i className="freight" /> Freight
          </p>
          <p role="status" className="demo-result">
            {accepted ? `Sample order recorded: ${quantity.toLocaleString("en-IN")} cartons from ${accepted}. Nothing was sent.` : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
function StorefrontDemo({ seen }) {
  const [item, setItem] = useState({ name: "Your business", title: "Five-ply shipping carton", price: "46", minimum: "500" });
  const field = (key, label, props) => (
    <label>
      {label}
      <input value={item[key]} onChange={(e) => setItem({ ...item, [key]: e.target.value })} autoComplete="off" name={"demo-" + key} {...props} />
    </label>
  );
  return (
    <section className="band plain" aria-labelledby="store-title">
      <div className="wrap split even">
        <div>
          <h2 id="store-title">Write a listing. See what buyers see.</h2>
          <p>Try it here. Nothing is saved until you join and publish from your own storefront.</p>
          <div className="demo-form">
            {field("name", "Business name", { maxLength: 40 })}
            {field("title", "What you sell", { maxLength: 60 })}
            {field("price", "Unit price (₹)", { inputMode: "numeric", maxLength: 7 })}
            {field("minimum", "Minimum quantity", { inputMode: "numeric", maxLength: 7 })}
          </div>
          <a className="button" href="/app/#/register" onClick={() => seen("signup_started")}>
            Start your business
          </a>
        </div>
        <article className="listing" aria-label="Listing preview">
          <svg viewBox="0 0 400 220" aria-hidden="true" className="dieline">
            <path d="M60 70h70v80H60zM130 70h100v80H130zM230 70h70v80h-70zM300 70h70v80h-70z" />
            <path d="M60 70l8-44h54l8 44M130 70V26h100v44M230 70l8-44h54l8 44M300 70V26h70v44M60 150l8 44h54l8-44M130 150v44h100v-44M230 150l8 44h54l8-44M300 150v44h70v-44M60 78l-24 8v48l24 8" />
          </svg>
          <h3>{item.title || "Untitled listing"}</h3>
          <p>
            <strong>{Number(item.price) > 0 ? money(Number(item.price)) : "Add a price"}</strong> each, minimum {Number(item.minimum) > 0 ? Number(item.minimum).toLocaleString("en-IN") : "not set"}
          </p>
          <p>{item.name || "Your business"}, shown after business review</p>
        </article>
      </div>
    </section>
  );
}
function Pipeline() {
  const [at, setAt] = useState(0);
  return (
    <section className="band pipeline" aria-labelledby="pipe-title">
      <div className="wrap">
        <h2 id="pipe-title">Follow one inquiry until it is an order.</h2>
        <div className="track" style={{ "--at": at }}>
          <div className="carrier" aria-hidden="true">
            <svg viewBox="0 0 60 60">
              <path className="top" d="M30 4 56 17 30 30 4 17z" />
              <path className="left" d="M4 17l26 13v26L4 43z" />
              <path className="right" d="M56 17 30 30v26l26-13z" />
            </svg>
          </div>
          <ol>
            {stages.map(([name], i) => (
              <li key={name}>
                <button aria-current={i === at ? "step" : undefined} onClick={() => setAt(i)}>
                  {name}
                </button>
              </li>
            ))}
          </ol>
        </div>
        <p className="stage-text" role="status">
          {stages[at][1]}
        </p>
        <button className="button" onClick={() => setAt((at + 1) % stages.length)}>
          {at === stages.length - 1 ? "Start again" : "Move to " + stages[at + 1][0].toLowerCase()}
        </button>
      </div>
    </section>
  );
}
export function Home({ seen, still, theme, state }) {
  const live = state?.listings?.slice(0, 3) || [];
  return (
    <>
      <Stage still={still} theme={theme} />
      <div id="story" className="story">
        <section className="panel hero" aria-labelledby="hero-title">
          <div className="wrap">
            <h1 id="hero-title">
              {["Buyers ask.", "Suppliers quote.", "Orders move."].map((line) => (
                <span className="mask" key={line}>
                  <span>{line} </span>
                </span>
              ))}
            </h1>
            <p className="lead">CircumUniverse is one workspace for finding suppliers, comparing quotations and recording orders. It starts with packaging in Pune.</p>
            <div className="actions">
              <a className="button big" href="/app/#/register" onClick={() => seen("hero_cta_clicked")}>
                Start your business
              </a>
              <a className="button big second" href="/app/#/discover" onClick={() => seen("marketplace_cta_clicked")}>
                Explore the marketplace
              </a>
            </div>
          </div>
        </section>
        {story.map(([name, title, text]) => (
          <section className={"panel " + name} key={name}>
            <div className="wrap">
              <div className="chapter">
                <h2>{title}</h2>
                <p>{text}</p>
              </div>
            </div>
          </section>
        ))}
      </div>
      <QuoteDemo seen={seen} />
      <section className="band kinds" aria-labelledby="kinds-title">
        <div className="wrap">
          <h2 id="kinds-title">What you can sell and source</h2>
          <ul>
            {kinds.map(([category, name, text]) => (
              <li key={category}>
                <a href={"/app/#/discover?category=" + category} onClick={() => seen("marketplace_cta_clicked")}>
                  <span className="kind-name">{name}</span>
                  <span>{text}</span>
                </a>
              </li>
            ))}
          </ul>
          {live.length > 0 && (
            <div className="live">
              <h3>On the marketplace now</h3>
              <ul>
                {live.map((l) => (
                  <li key={l.id}>
                    <a href={"/app/#/discover?store=" + l.org}>
                      <strong>{l.title}</strong>
                      <span>
                        {money(l.price)} from {l.name}, {l.city}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
      <StorefrontDemo seen={seen} />
      <Pipeline />
      <section className="band plain" aria-labelledby="ads-title">
        <div className="wrap split even">
          <h2 id="ads-title">Put a listing in front of more buyers.</h2>
          <div>
            <p>Request a sponsored placement with your own budget. Our team sends a proposal, and nothing starts until you approve it. Sponsored listings are always marked, and each inquiry they bring is counted.</p>
            <a className="button second" href="/advertising/" onClick={() => seen("advertising_cta_clicked")}>
              See how campaigns work
            </a>
          </div>
        </div>
      </section>
      <section className="band" aria-labelledby="plans-title">
        <div className="wrap">
          <h2 id="plans-title">Buyers join free. Suppliers start free.</h2>
          <Plans seen={seen} />
        </div>
      </section>
      <section className="band plain" aria-labelledby="trust-title">
        <div className="wrap">
          <h2 id="trust-title">What protects your business here</h2>
          <dl className="facts">
            <div>
              <dt>Reviewed businesses</dt>
              <dd>An administrator approves each business before it can list, request or quote. A business can be suspended.</dd>
            </div>
            <div>
              <dt>Separate records</dt>
              <dd>The database itself blocks one organization from reading another organization's leads, quotations and messages.</dd>
            </div>
            <div>
              <dt>Stronger sign-in</dt>
              <dd>You can turn on authenticator codes. Changing them signs out every open session.</dd>
            </div>
            <div>
              <dt>Your data, on request</dt>
              <dd>Download your organization's records from the dashboard whenever you want.</dd>
            </div>
          </dl>
        </div>
      </section>
      <section className="band" aria-labelledby="faq-title">
        <div className="wrap split">
          <div>
            <h2 id="faq-title">Before you join</h2>
            <a href="/faq/">Read all questions</a>
          </div>
          <Questions items={questions.slice(0, 5)} />
        </div>
      </section>
      <section id="finale" className="panel finale" aria-labelledby="final-title">
        <div className="wrap">
          <h2 id="final-title">Your next order starts with one request.</h2>
          <div className="actions">
            <a className="button big" href="/app/#/register" onClick={() => seen("signup_started")}>
              Start your business
            </a>
            <a className="button big second" href="/app/#/discover" onClick={() => seen("marketplace_cta_clicked")}>
              Explore the marketplace
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
export function Questions({ items }) {
  return (
    <div className="questions">
      {items.map(([question, answer]) => (
        <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  );
}
