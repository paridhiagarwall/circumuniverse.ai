import { useCallback, useEffect, useRef, useState } from "react";
import { readProblem } from "./common.js";
// Loads one command and reloads on demand. A late answer never replaces a newer one.
export function useCommand(api, action, body = {}) {
  const [state, set] = useState({ data: null, error: "", loading: true });
  const turn = useRef(0), key = JSON.stringify(body);
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    set((s) => ({ ...s, loading: true }));
    try {
      const data = await api(action, JSON.parse(key));
      if (mine === turn.current) set({ data, error: "", loading: false });
    } catch (e) {
      if (mine === turn.current) set((s) => ({ ...s, error: readProblem(e), loading: false }));
    }
    // api is recreated on each render but always calls the same endpoint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, key]);
  useEffect(() => { reload(); }, [reload]);
  // The shell asks for fresh data after a conflict, or when the person opens the same page again.
  useEffect(() => {
    addEventListener("cu-stale", reload);
    return () => removeEventListener("cu-stale", reload);
  }, [reload]);
  return { ...state, reload };
}
export function Loaded({ state, empty, children }) {
  if (state.error) return <div role="alert">{state.error} <button onClick={state.reload}>Try again</button></div>;
  if (!state.data) return <p>Loading…</p>;
  return empty?.(state.data) || children(state.data);
}
export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export function Field({ label, name, options, type = "text", ...props }) {
  return (
    <label>
      {label}
      {options ? (
        // Text inputs follow a changed record by themselves. A select needs a new key.
        <select key={props.defaultValue} name={name} {...props}>
          {options.map((o) => (
            <option key={o.value ?? o} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          required
          maxLength={type === "text" ? 300 : undefined}
          min={type === "number" ? 1 : undefined}
          {...props}
        />
      )}
    </label>
  );
}
