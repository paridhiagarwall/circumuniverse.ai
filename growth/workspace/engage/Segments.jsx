import { useState } from "react";
import { day, Loaded, useCommand } from "../ui.jsx";
import { describeRule, newCondition } from "./graph.js";
import { Notice, Select } from "./parts.jsx";
import { RuleEditor } from "./RuleEditor.jsx";
import { useAction } from "./useAction.js";
function History({ api, id, options }) {
  const state = useCommand(api, "segment_history", { id });
  return (
    <Loaded state={state}>
      {({ versions }) => (
        <ul className="thread">
          {versions.map((v) => <li key={v.version}>Version {v.version} · {day(v.at)} · {v.total} organizations<br /><small>{v.rule ? describeRule(v.rule, options.fields) : "Fixed list"}</small></li>)}
        </ul>
      )}
    </Loaded>
  );
}
function Editor({ api, options, segment, readOnly, onSaved, onClose }) {
  const [name, setName] = useState(segment?.name ?? ""), [kind, setKind] = useState(segment?.kind ?? "dynamic");
  const [rule, setRule] = useState(segment?.rule ?? { all: [newCondition()] }), [ids, setIds] = useState((segment?.orgs ?? []).join(", "));
  const [preview, show] = useState(null), action = useAction();
  const input = () => (kind === "dynamic" ? { kind, rule } : { kind, orgs: ids.split(/[\s,]+/).filter(Boolean).map(Number) });
  return (
    <section aria-label={segment ? "Edit segment" : "New segment"}>
      <h2>{segment ? segment.name : "New segment"}</h2>
      <Notice action={action} />
      <form onSubmit={async (e) => {
        e.preventDefault();
        const saved = await action.go(() => api("segment_save", { ...input(), name, ...(segment ? { id: segment.id, version: segment.version } : {}) }), "Segment saved");
        if (saved) onSaved();
      }}>
        <fieldset disabled={readOnly || action.busy} className="plainset">
          <div className="fields">
            <label>Name<input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <Select label="Members" value={kind} onChange={setKind} options={[{ value: "dynamic", label: "Follow a rule" }, { value: "static", label: "Fixed list" }]} />
          </div>
          {kind === "dynamic" ? <RuleEditor rule={rule} onChange={setRule} options={options} />
            : <label>Organization numbers, separated by commas<input value={ids} onChange={(e) => setIds(e.target.value)} placeholder="12, 40" /></label>}
        </fieldset>
        <div className="actions">
          <button type="button" className="quiet" disabled={action.busy} onClick={async () => show(await action.go(() => api("segment_preview", input())))}>Preview</button>
          {!readOnly && <button disabled={action.busy}>Save segment</button>}
          <button type="button" className="quiet" onClick={onClose}>Close</button>
        </div>
      </form>
      {preview && (
        <div role="status">
          <strong>{preview.total} organizations match now.</strong> {preview.sample.map((o) => `${o.name} (${o.id})`).join(", ")}{preview.total > 20 ? " and more" : ""}
        </div>
      )}
      {segment && <><h3>History</h3><History api={api} id={segment.id} options={options} /></>}
    </section>
  );
}
export function Segments({ api, me }) {
  const state = useCommand(api, "segments_list"), [open, setOpen] = useState(null), readOnly = !me.permissions.includes("engage.write");
  return (
    <Loaded state={state}>
      {(data) => {
        const chosen = data.segments.find((s) => s.id === open);
        return (
          <>
            <div className="bar"><h2>Segments</h2>{!readOnly && <button onClick={() => setOpen("new")}>New segment</button>}</div>
            {(open === "new" || chosen) && <Editor key={open + ":" + chosen?.version} api={api} options={data} segment={chosen} readOnly={readOnly} onSaved={() => { state.reload(); if (open === "new") setOpen(null); }} onClose={() => setOpen(null)} />}
            <section>
              <p>A segment is a group of customers. A rule updates the group by itself. A fixed list changes only by hand.</p>
              {!data.segments.length && <p>No segments yet.</p>}
              <ul className="thread">
                {data.segments.map((s) => (
                  <li key={s.id} className="row">
                    <span><strong>{s.name}</strong><br /><small>{s.rule ? describeRule(s.rule, data.fields) : "Fixed list"} · {s.total} when saved on {day(s.updated)}</small></span>
                    <button className="quiet" aria-label={"Open " + s.name} onClick={() => setOpen(s.id)}>Open</button>
                  </li>
                ))}
              </ul>
            </section>
          </>
        );
      }}
    </Loaded>
  );
}
