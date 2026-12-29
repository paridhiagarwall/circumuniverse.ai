import { useEffect, useState } from "react";
const key = "cu-motion";
const read = (name) => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
};
const write = (name, value) => {
  try {
    localStorage.setItem(name, value);
  } catch {
    /* The choice lasts for this page only. */
  }
};
// One motion decision for the page: the system setting, or the visitor's own choice.
export function useMotion() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(query.matches || read(key) === "still");
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.motion = still ? "still" : "full";
  }, [still]);
  return [
    still,
    () => {
      write(key, still ? "full" : "still");
      setStill(!still);
    },
  ];
}
export function useTheme() {
  const [theme, setTheme] = useState(null);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setTheme(root.dataset.theme);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return [
    theme,
    () => {
      const next = theme === "dark" ? "light" : "dark";
      write("cu-theme", next);
      document.documentElement.dataset.theme = next;
    },
  ];
}
export function track(name, page) {
  fetch("/v1/track", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", "X-Workspace": "growth" },
    body: JSON.stringify({ name, page }),
  }).catch(() => {});
}
