import { ArrowUpRight } from "lucide-react";
import { Brand } from "./Brand.jsx";
// Hash links would change the page, so the skip link moves focus itself.
export function SkipLink() {
  return (
    <a
      className="skip"
      href="#content"
      onClick={(e) => {
        e.preventDefault();
        document.getElementById("content").focus();
      }}
    >
      Skip to content
    </a>
  );
}
export function PublicHeader({ page, move }) {
  return (
    <>
      <SkipLink />
      <header className="public">
        <Brand onClick={() => move("Discover")} />
        <nav aria-label="Main">
          <button
            type="button"
            className="plain"
            aria-current={page === "Discover" ? "page" : undefined}
            onClick={() => move("Discover")}
          >
            Discover
          </button>
          <a href="/">About</a>
        </nav>
        <button type="button" className="plain" onClick={() => move("Sign in")}>
          Sign in
        </button>
        <button type="button" className="primary" onClick={() => move("Register")}>
          Join free <ArrowUpRight size={16} aria-hidden="true" />
        </button>
      </header>
    </>
  );
}
