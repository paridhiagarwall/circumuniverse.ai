import { useEffect, useState } from "react";
export function useDebounced(value, wait = 250) {
  const [settled, settle] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => settle(value), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return settled;
}
// Runs one command at a time and keeps its error next to the form that caused it.
export function useAction() {
  const [state, set] = useState({ busy: false, error: "" });
  async function perform(work) {
    set({ busy: true, error: "" });
    try {
      const result = await work();
      set({ busy: false, error: "" });
      return result;
    } catch (e) {
      set({ busy: false, error: explain(e) });
      return null;
    }
  }
  return { ...state, perform };
}
export const explain = (e) =>
  e instanceof TypeError ? "Connection interrupted. Check the record before you try again." : e.message;
export const formBody = (form) => Object.fromEntries(new FormData(form));
