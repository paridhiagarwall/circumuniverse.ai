import { newCondition, words } from "./graph.js";
import { Select } from "./parts.jsx";
const comparisons = { text: ["is", "is_not", "contains"], number: ["is", "is_not", "more_than", "less_than"] };
function Leaf({ rule, onChange, options }) {
  const { fields } = options, field = fields[rule.field];
  function choose(key) {
    const [kind, name] = key.split(":");
    if (kind === "event") return onChange({ event: name, op: "did", days: 7 });
    onChange({ field: name, op: "is", value: fields[name].type === "number" ? 0 : (fields[name].choices?.[0] ?? "") });
  }
  return (
    <div className="fields">
      <label>
        Condition
        <select value={rule.event ? "event:" + rule.event : "field:" + rule.field} onChange={(e) => choose(e.target.value)}>
          <optgroup label="Facts">{Object.entries(fields).map(([key, f]) => <option key={key} value={"field:" + key}>{f.label}</option>)}</optgroup>
          <optgroup label="Events">{[...options.events, ...options.client_events].map((name) => <option key={name} value={"event:" + name}>{words(name)}</option>)}</optgroup>
        </select>
      </label>
      <Select label="Comparison" value={rule.op} onChange={(op) => onChange({ ...rule, op })} options={(rule.event ? ["did", "did_not"] : comparisons[field?.type ?? "text"]).map((value) => ({ value, label: words(value) }))} />
      {rule.event ? (
        <label>Within days<input type="number" min={1} max={180} value={rule.days ?? ""} onChange={(e) => onChange({ ...rule, days: e.target.value === "" ? null : Number(e.target.value) })} /></label>
      ) : field?.choices && rule.op !== "contains" ? (
        <Select label="Value" value={rule.value} onChange={(value) => onChange({ ...rule, value })} options={field.choices.map((value) => ({ value, label: words(value) }))} />
      ) : (
        <label>Value<input type={field?.type === "number" ? "number" : "text"} maxLength={100} value={rule.value ?? ""}
          onChange={(e) => onChange({ ...rule, value: field?.type !== "number" ? e.target.value : e.target.value === "" ? null : Number(e.target.value) })} /></label>
      )}
    </div>
  );
}
export function RuleEditor({ rule, onChange, options, label = "Rule", depth = 1 }) {
  const mode = rule.any ? "any" : "all", parts = rule.all ?? rule.any ?? [rule];
  const set = (next, how = mode) => onChange({ [how]: next });
  return (
    <fieldset className="rule">
      <legend>{label}</legend>
      <Select label="Match" value={mode} onChange={(how) => set(parts, how)} options={[{ value: "all", label: "All conditions (and)" }, { value: "any", label: "Any condition (or)" }]} />
      {parts.map((part, n) => (
        <div key={n} className="part">
          {part.all || part.any
            ? <RuleEditor rule={part} depth={depth + 1} label={`Group ${n + 1}`} options={options} onChange={(next) => set(parts.map((p, k) => (k === n ? next : p)))} />
            : <Leaf rule={part} options={options} onChange={(next) => set(parts.map((p, k) => (k === n ? next : p)))} />}
          {parts.length > 1 && <button type="button" className="quiet" aria-label={`Remove condition ${n + 1} from ${label}`} onClick={() => set(parts.filter((_, k) => k !== n))}>Remove</button>}
        </div>
      ))}
      <div className="actions">
        <button type="button" className="quiet" disabled={parts.length >= 20} onClick={() => set([...parts, newCondition()])}>Add condition</button>
        {depth < 4 && <button type="button" className="quiet" disabled={parts.length >= 20} onClick={() => set([...parts, { any: [newCondition()] }])}>Add group</button>}
      </div>
    </fieldset>
  );
}
export function OptionalRule({ rule, onChange, options, label, hint }) {
  return (
    <div>
      <label className="consent">
        <input type="checkbox" checked={Boolean(rule)} onChange={(e) => onChange(e.target.checked ? { all: [newCondition()] } : undefined)} />
        <span>{hint}</span>
      </label>
      {rule && <RuleEditor rule={rule} onChange={onChange} options={options} label={label} />}
    </div>
  );
}
