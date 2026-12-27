import { useEffect, useRef, useState } from "react";
import { day } from "../ui.jsx";
import { number } from "./labels.js";
// A heading that takes the focus when its panel opens, so keyboard and screen reader users land there.
export function Heading({ children, level: Tag = "h2", id }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.focus(); }, []);
  return <Tag id={id} tabIndex={-1} ref={ref}>{children}</Tag>;
}
export const Suspended = ({ of }) => (of?.suspended ? <> <span className="tag">Suspended</span></> : null);
export function Pager({ page, more, busy, go }) {
  if (!page && !more) return null;
  return (
    <div className="actions">
      <button className="plain" disabled={!page || busy} onClick={() => go(page - 1)}>Previous</button>
      <span>Page {page + 1}</span>
      <button className="plain" disabled={!more || busy} onClick={() => go(page + 1)}>Next</button>
    </div>
  );
}
// A button that opens one text field. The step runs only after the person sends it.
export function Ask({ label, about, field, send, submit, busy, optional, maxLength = 300, hint }) {
  const [open, show] = useState(false), input = useRef(null), opener = useRef(null);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  const close = () => { show(false); setTimeout(() => opener.current?.focus()); };
  if (!open) return <button type="button" className="plain" ref={opener} disabled={busy} aria-label={about ? label + ": " + about : undefined} onClick={() => show(true)}>{label}</button>;
  return (
    <form className="fields whole" onSubmit={async (e) => { e.preventDefault(); if (await submit(input.current.value.trim())) show(false); }} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <label className="whole">{field}<textarea ref={input} required={!optional} maxLength={maxLength} /></label>
      {hint && <p className="whole">{hint}</p>}
      <button className="primary" disabled={busy}>{send}</button>
      <button type="button" className="plain" onClick={close}>Close</button>
    </form>
  );
}
export function Facts({ list }) {
  return <dl className="facts">{list.filter(([, v]) => v).map(([name, value], i) => <div key={i}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}
export function Specification({ of: r }) {
  const notes = r.notes ?? r.request_notes;
  return <>
    <Facts list={[["Quantity", number(r.qty ?? r.quantity)], ["Category", r.category], ["Delivery city", r.city], ["Needed by", r.needed && day(r.needed)], ...r.specs.map((s) => [s.name, s.value])]} />
    {notes && <p>{notes}</p>}
  </>;
}
export const Revisions = ({ list }) => list.map((r) => <details key={r.revision}><summary>Revision {r.revision}, replaced {day(r.replaced)}</summary><p>{r.title}</p><Specification of={r} /></details>);
