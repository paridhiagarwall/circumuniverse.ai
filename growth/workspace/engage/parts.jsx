import { useState } from "react";
export function Notice({ action }) {
  if (action.error) return <p role="alert">{action.error}</p>;
  return action.note ? <p role="status">{action.note}</p> : null;
}
export function Select({ label, options, onChange, ...props }) {
  return (
    <label>
      {label}
      <select onChange={(e) => onChange(e.target.value)} {...props}>
        {options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
      </select>
    </label>
  );
}
// Asks once more in place, so a single wrong click never publishes or archives.
export function Confirm({ label, question, onConfirm, disabled }) {
  const [asked, ask] = useState(false);
  if (!asked) return <button type="button" className="quiet" disabled={disabled} onClick={() => ask(true)}>{label}</button>;
  return (
    <span className="confirm" role="group" aria-label={question}>
      {question}
      <button type="button" autoFocus onClick={() => { ask(false); onConfirm(); }}>Yes, {label.toLowerCase()}</button>
      <button type="button" className="quiet" onClick={() => ask(false)}>No</button>
    </span>
  );
}
