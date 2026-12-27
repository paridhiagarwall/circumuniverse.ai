import { useState } from "react";
import { words } from "./text.js";
export function Input({ label, options, rows, ...props }) {
  return (
    <label>
      {label}
      {options ? (
        <select {...props}>{options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? words(o)}</option>)}</select>
      ) : rows ? (
        <textarea rows={rows} {...props} style={{ display: "block", width: "100%", marginTop: 5, padding: 10, font: "inherit", borderRadius: 6 }} />
      ) : (
        <input {...props} />
      )}
    </label>
  );
}
export function Check({ label, ...props }) {
  return <label className="consent"><input type="checkbox" {...props} /> {label}</label>;
}
// onSend gets the form values. The form clears after a successful command.
export function Form({ label, busy, onSend, children }) {
  return (
    <form className="fields" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (await onSend(Object.fromEntries(new FormData(form)), form)) form.reset();
    }}>
      {children}
      <button disabled={busy}>{label}</button>
    </form>
  );
}
// A second click confirms. The question stays in the page, so screen readers and keyboards reach it.
export function Confirm({ label, question, busy, onConfirm }) {
  const [asking, ask] = useState(false);
  if (!asking) return <button type="button" disabled={busy} onClick={() => ask(true)}>{label}</button>;
  return (
    <div role="group" aria-label={label}>
      <p>{question}</p>
      <div className="chips">
        <button type="button" autoFocus onClick={() => ask(false)}>Keep as it is</button>
        <button type="button" disabled={busy} onClick={() => { ask(false); onConfirm(); }}>Yes, {label.toLowerCase()}</button>
      </div>
    </div>
  );
}
export function Stats({ items }) {
  return <dl className="stats">{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}
