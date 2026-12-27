import { useState } from "react";
const key = "cu-theme";
const saved = () => {
  try {
    return localStorage.getItem(key) || "system";
  } catch {
    return "system";
  }
};
// theme.js applies the same key before the first paint.
export function useThemeChoice() {
  const [choice, setChoice] = useState(saved);
  return [
    choice,
    (next) => {
      setChoice(next);
      try {
        if (next === "system") localStorage.removeItem(key);
        else localStorage.setItem(key, next);
      } catch {
        /* The choice lasts until the page closes. */
      }
      document.documentElement.dataset.theme =
        next === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : next;
    },
  ];
}
