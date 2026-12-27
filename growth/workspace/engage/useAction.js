import { useState } from "react";
// Runs one command at a time and keeps its answer next to the form that sent it.
export function useAction() {
  const [state, set] = useState({ busy: false, error: "", note: "" });
  async function go(work, note = "") {
    set({ busy: true, error: "", note: "" });
    try {
      const result = await work();
      set({ busy: false, error: "", note });
      return result ?? true;
    } catch (e) {
      set({ busy: false, error: e.message, note: "" });
      return null;
    }
  }
  return { ...state, go };
}
