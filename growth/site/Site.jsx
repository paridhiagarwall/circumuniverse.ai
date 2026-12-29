import React, { useEffect, useState } from "react";
import { pages } from "./content.js";
import { track, useMotion, useTheme } from "./motion.js";
import { Home } from "./Home.jsx";
import { About, Advertising, Faq, Legal, Pricing, Solutions } from "./Pages.jsx";

const views = { home: Home, solutions: Solutions, advertising: Advertising, pricing: Pricing, faq: Faq, about: About, legal: Legal };
const menu = ["solutions", "advertising", "pricing", "faq", "about"].map((name) => pages.find((p) => p.name === name));

function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <path className="mark-top" d="M16 2 29 9 16 16 3 9z" />
      <path className="mark-right" d="M16 16 29 9v14l-13 7z" />
      <path className="mark-left" d="M16 16 3 9v14l13 7z" />
    </svg>
  );
}
export function Site({ page }) {
  const [still, toggleMotion] = useMotion();
  const [theme, toggleTheme] = useTheme();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const View = views[page];
  const seen = (name) => track(name, page);
  useEffect(() => {
    track(page === "pricing" ? "pricing_viewed" : "landing_page_viewed", page);
    fetch("/v1/state")
      .then((res) => (res.ok ? res.json() : null))
      .then(setState)
      .catch(() => {});
  }, [page]);
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      document.getElementById("menu-button").focus();
    };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [open]);
  const links = (
    <>
      <a href="/app/#/discover" onClick={() => seen("marketplace_cta_clicked")}>
        Marketplace
      </a>
      {menu.map((p) => (
        <a key={p.name} href={p.path} aria-current={p.name === page ? "page" : undefined}>
          {p.label}
        </a>
      ))}
    </>
  );
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="nav">
        <a className="logo" href="/">
          <Mark />
          CircumUniverse
        </a>
        <nav aria-label="Main" className="nav-links">
          {links}
        </nav>
        <div className="nav-actions">
          <button className="quiet" onClick={toggleTheme}>
            {theme === "dark" ? "Light theme" : "Dark theme"}
          </button>
          {state?.me ? (
            <a className="button" href="/app/#/dashboard">
              Open workspace
            </a>
          ) : (
            <>
              <a className="sign-in" href="/app/#/sign-in">
                Sign in
              </a>
              <a className="button" href="/app/#/register" onClick={() => seen("signup_started")}>
                Get started
              </a>
            </>
          )}
          <button id="menu-button" className="menu-button quiet" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
            {open ? "Close" : "Menu"}
          </button>
        </div>
        <nav id="menu" aria-label="Menu" className="menu" hidden={!open}>
          {links}
          {state?.me ? (
            <a href="/app/#/dashboard">Open workspace</a>
          ) : (
            <>
              <a href="/app/#/sign-in">Sign in</a>
              <a href="/app/#/register" onClick={() => seen("signup_started")}>
                Get started
              </a>
            </>
          )}
          <button className="quiet" onClick={toggleTheme}>
            {theme === "dark" ? "Use light theme" : "Use dark theme"}
          </button>
        </nav>
      </header>
      <main id="content" className={"page page-" + page}>
        <View seen={seen} still={still} theme={theme} state={state} />
      </main>
      <footer>
        <div className="wrap footer">
          <p className="footer-name">
            <Mark /> CircumUniverse
          </p>
          <nav aria-label="Footer">
            {links}
            <a href="/legal/">Privacy and terms</a>
            <a href="/legal/#accessibility">Accessibility</a>
          </nav>
          <button className="quiet" aria-pressed={still} onClick={toggleMotion}>
            {still ? "Play motion" : "Pause motion"}
          </button>
        </div>
      </footer>
    </>
  );
}
