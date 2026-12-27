import { lazy, Suspense, useEffect, useState } from "react";
import { draft } from "../common.js";
import { Loaded, useCommand } from "../ui.jsx";
import { addStep, newGraph, stepNames } from "./graph.js";
import { JourneyHistory } from "./JourneyHistory.jsx";
import { Confirm, Notice, Select } from "./parts.jsx";
import { OptionalRule } from "./RuleEditor.jsx";
import { StepForm, TriggerForm } from "./StepForm.jsx";
import { useAction } from "./useAction.js";
const Canvas = lazy(() => import("./Canvas.jsx"));
function TestRun({ api, id, dirty }) {
  const [q, setQ] = useState(""), [org, setOrg] = useState(""), [result, show] = useState(null), action = useAction();
  const found = useCommand(api, "customers_list", { q });
  return (
    <section aria-label="Test run">
      <h3>Test run</h3>
      <p>Follows the saved draft for one customer with today's facts. It sends nothing and saves nothing.</p>
      <Notice action={action} />
      <form className="fields" onSubmit={(e) => { e.preventDefault(); setQ(new FormData(e.currentTarget).get("q")); }}>
        <label>Find a customer<input name="q" type="search" maxLength={100} /></label><button className="quiet">Find</button>
      </form>
      <Loaded state={found} empty={(d) => !d.customers.length && <p>No customers match.</p>}>
        {(d) => (
          <div className="fields">
            <Select label="Customer" value={org} onChange={setOrg} options={[{ value: "", label: "Choose a customer" }, ...d.customers.map((c) => ({ value: c.id, label: c.name }))]} />
            <button disabled={!org || dirty || action.busy} onClick={async () => show(await action.go(() => api("journey_test", { id, org: Number(org) })))}>Run test</button>
          </div>
        )}
      </Loaded>
      {dirty && <p>Save the draft before you test it.</p>}
      {result && <div role="status"><ol>{result.path.map((p, n) => <li key={n}>{stepNames[p.type]}: {p.result}</li>)}</ol>{result.end}</div>}
    </section>
  );
}
function Editor({ api, me, list, journey, found, onChanged, onOpen }) {
  const can = (p) => me.permissions.includes(p), [saved, setSaved] = useState(journey), action = useAction();
  const [name, setName] = useState(journey?.name ?? ""), [graph, setGraph] = useState(journey?.graph ?? newGraph());
  const [problems, setProblems] = useState(found), [dirty, setDirty] = useState(!journey), [canvas, setCanvas] = useState(false);
  const readOnly = !can("engage.write") || saved?.status === "archived";
  const touch = () => { setDirty(true); draft.set(true); };
  const edit = (next) => { setGraph(next); touch(); };
  useEffect(() => () => draft.set(false), []);
  async function save() {
    const answer = await action.go(() => api("journey_save", { name, graph, ...(saved ? { id: saved.id, revision: saved.revision } : {}) }), "Draft saved");
    if (!answer) return;
    setProblems(answer.problems);
    setDirty(false);
    draft.set(false);
    setSaved({ ...(saved ?? { status: "draft", version: null }), id: answer.id, revision: answer.revision });
    onChanged();
  }
  async function change(command, status, note) {
    const answer = await action.go(() => api(command, { id: saved.id, ...(command === "journey_publish" ? { revision: saved.revision } : {}) }), note);
    if (!answer) return;
    setSaved({ ...saved, status, version: answer.version ?? saved.version });
    onChanged();
  }
  const blocked = action.busy || dirty;
  return (
    <>
      <section aria-label="Journey">
        <h2>{name || "New journey"}</h2>
        <p>State: <strong>{saved?.status ?? "not saved"}</strong>{saved?.version ? ` · version ${saved.version} is the published one` : ""}{dirty ? " · unsaved changes" : ""}. Edits change the draft only. Customers follow the published version.</p>
        <Notice action={action} />
        {problems.length > 0 && <div role="alert">Fix these before you publish:<ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
        <div className="actions">
          {!readOnly && <button disabled={action.busy || !dirty || !name.trim()} onClick={save}>Save draft</button>}
          {saved && saved.status !== "archived" && can("engage.publish") && <Confirm label="Publish" question="Publish this draft for real customers?" disabled={blocked || problems.length > 0} onConfirm={() => change("journey_publish", "published", "Journey published")} />}
          {saved?.status === "published" && can("engage.write") && <button className="quiet" disabled={action.busy} onClick={() => change("journey_pause", "paused", "Journey paused")}>Pause</button>}
          {saved?.status === "paused" && can("engage.publish") && <button className="quiet" disabled={action.busy} onClick={() => change("journey_resume", "published", "Journey resumed")}>Resume</button>}
          {saved && can("engage.write") && <button className="quiet" disabled={action.busy} onClick={async () => { if (!draft.leave()) return; const copy = await action.go(() => api("journey_clone", { id: saved.id })); if (copy) { onChanged(); onOpen(copy.id); } }}>Copy journey</button>}
          {saved && saved.status !== "archived" && can(saved.version ? "engage.publish" : "engage.write") && <Confirm label="Archive" question="Archive it and end all active runs?" disabled={action.busy} onConfirm={() => change("journey_archive", "archived", "Journey archived")} />}
        </div>
      </section>
      <section aria-label="Settings">
        <fieldset disabled={readOnly} className="plainset">
          <label>Name<input required maxLength={80} value={name} onChange={(e) => { setName(e.target.value); touch(); }} /></label>
          <h3>Start</h3>
          <TriggerForm graph={graph} onChange={edit} options={list} segments={list.segments} />
          <OptionalRule rule={graph.trigger?.rule} onChange={(rule) => edit({ ...graph, trigger: { ...graph.trigger, rule } })} options={list} label="Start filter" hint="Start only for customers that match a rule" />
          <h3>Early end</h3>
          <OptionalRule rule={graph.exit} onChange={(exit) => edit({ ...graph, exit })} options={list} label="Exit rule" hint="End the journey as soon as a rule matches. It is checked before every step." />
        </fieldset>
      </section>
      <section aria-label="Steps">
        <div className="bar"><h3>Steps</h3><button className="quiet" aria-expanded={canvas} onClick={() => setCanvas(!canvas)}>{canvas ? "Hide canvas" : "Show canvas"}</button></div>
        {canvas && (
          <Suspense fallback={<p>Loading the canvas…</p>}>
            <Canvas graph={graph} onChange={edit} readOnly={readOnly} onSelect={(id) => document.getElementById("step-" + id)?.focus()} />
          </Suspense>
        )}
        <fieldset disabled={readOnly} className="plainset">
          <ol className="steps">{graph.nodes.map((step, index) => <StepForm key={step.id} graph={graph} step={step} index={index} onChange={edit} options={list} />)}</ol>
          <div className="actions" role="group" aria-label="Add a step">
            {Object.entries(stepNames).map(([type, label]) => <button key={type} type="button" className="quiet" disabled={graph.nodes.length >= 50} onClick={() => edit(addStep(graph, type))}>Add {label.toLowerCase()}</button>)}
          </div>
        </fieldset>
      </section>
      {saved && can("engage.write") && can("customers.read") && <TestRun api={api} id={saved.id} dirty={dirty} />}
      {saved && <JourneyHistory key={saved.id + saved.status + saved.version} api={api} id={saved.id} onRestore={readOnly ? null : (old) => edit(old)} />}
    </>
  );
}
function Opened(props) {
  const state = useCommand(props.api, "journey_open", { id: props.id });
  return <Loaded state={state}>{(d) => <Editor {...props} journey={d.journey} found={d.problems} />}</Loaded>;
}
export const JourneyEditor = (props) => (props.id === "new" ? <Editor {...props} journey={null} found={[]} /> : <Opened {...props} />);
