import { linksOf, removeStep, stepNames, stepTitle, updateStep } from "./graph.js";
import { Select } from "./parts.jsx";
import { RuleEditor } from "./RuleEditor.jsx";
const linkNames = { next: "Then go to", yes: "If yes, go to", no: "If no, go to" };
export function StepForm({ graph, step, index, onChange, options }) {
  const set = (change) => onChange(updateStep(graph, step.id, change));
  const targets = [{ value: "", label: "Choose a step" }, ...graph.nodes.filter((s) => s.id !== step.id).map((s) => ({ value: s.id, label: stepTitle(graph, s.id) }))];
  return (
    <li>
      <fieldset id={"step-" + step.id} tabIndex={-1}>
        <legend>{index + 1}. {stepNames[step.type] ?? step.type}{graph.start === step.id ? " · first step" : ""}</legend>
        {step.type === "delay" && <label>Hours to wait<input type="number" min={1} max={2160} value={step.hours ?? ""} onChange={(e) => set({ hours: e.target.value === "" ? null : Number(e.target.value) })} /></label>}
        {step.type === "condition" && <RuleEditor rule={step.rule ?? {}} onChange={(rule) => set({ rule })} options={options} label={`Rule of step ${index + 1}`} />}
        {(step.type === "message" || step.type === "task") && <label>{step.type === "task" ? "What staff should do" : "Title"}<input maxLength={120} value={step.title ?? ""} onChange={(e) => set({ title: e.target.value })} /></label>}
        {step.type === "message" && (
          <>
            <label>Text<textarea rows={3} maxLength={500} value={step.body ?? ""} onChange={(e) => set({ body: e.target.value })} /></label>
            <Select label="Page that the message opens" value={step.page} onChange={(page) => set({ page })} options={options.pages} />
          </>
        )}
        <div className="fields">
          {linksOf(step).map((link) => <Select key={link} label={linkNames[link]} value={step[link] ?? ""} onChange={(value) => set({ [link]: value })} options={targets} />)}
        </div>
        <div className="actions">
          {graph.start !== step.id && <button type="button" className="quiet" onClick={() => onChange({ ...graph, start: step.id })}>Make first step</button>}
          {graph.nodes.length > 1 && <button type="button" className="quiet" aria-label={"Remove step " + (index + 1)} onClick={() => onChange(removeStep(graph, step.id))}>Remove</button>}
        </div>
      </fieldset>
    </li>
  );
}
export function TriggerForm({ graph, onChange, options, segments }) {
  const t = graph.trigger ?? {}, set = (change) => onChange({ ...graph, trigger: { ...t, ...change } });
  const start = { event: { event: "business_verified" }, segment: { segment: segments[0]?.id ?? null }, daily: { hour: 10 } };
  const flag = (key, text) => <label className="consent"><input type="checkbox" checked={t[key] === true} onChange={(e) => set({ [key]: e.target.checked })} /><span>{text}</span></label>;
  return (
    <>
      <div className="fields">
        <Select label="Starts" value={t.type} onChange={(type) => onChange({ ...graph, trigger: { type, ...start[type], ...(t.rule ? { rule: t.rule } : {}), once: t.once === true } })}
          options={[{ value: "event", label: "When an event happens" }, { value: "segment", label: "When a customer enters a segment" }, { value: "daily", label: "Every day" }]} />
        {t.type === "event" && <Select label="Event" value={t.event} onChange={(event) => set({ event })} options={options.events.map((value) => ({ value, label: value.replaceAll("_", " ") }))} />}
        {t.type === "segment" && <Select label="Segment" value={t.segment ?? ""} onChange={(v) => set({ segment: Number(v) })} options={segments.length ? segments.map((s) => ({ value: s.id, label: s.name })) : [{ value: "", label: "Create a segment first" }]} />}
        {t.type === "daily" && <label>Hour, India time<input type="number" min={0} max={23} value={t.hour ?? ""} onChange={(e) => set({ hour: e.target.value === "" ? null : Number(e.target.value) })} /></label>}
        <label>Days before the same customer can start again<input type="number" min={0} max={365} value={t.wait_days ?? 0} disabled={t.once === true} onChange={(e) => set({ wait_days: Number(e.target.value) })} /></label>
      </div>
      {flag("once", "Start only once for each customer")}
      {t.type === "segment" && flag("current", "Also start for customers who are in the segment at publication")}
    </>
  );
}
