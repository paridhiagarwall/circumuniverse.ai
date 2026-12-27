import { useState } from "react";
import { Loaded, useCommand } from "../ui.jsx";
import { Check, Confirm, Form, Input } from "./parts.jsx";
import { words } from "./text.js";
const wide = { flex: "1 1 100%", minWidth: 0 };
const environments = ["local", "preview", "production"];
const targets = (f) => [
  f.organizations.length ? "Always for organizations " + f.organizations.join(", ") : "",
  `${f.percentage}% of${f.organizations.length ? " other" : " all"} organizations`,
  f.roles.length ? "Only roles: " + f.roles.join(", ") : "",
  f.environments.length ? "Only in: " + f.environments.join(", ") : "",
].filter(Boolean).join(" · ");
export function FeatureFlags({ api, run, busy }) {
  const state = useCommand(api, "flags_list"), [editing, edit] = useState(null);
  const save = async (body, message) => {
    const ok = await run("flag_save", body, null, message);
    if (ok) edit(null);
    state.reload();
    return ok;
  };
  return (
    <Loaded state={state}>
      {({ flags, roles }) => (
        <>
          <section>
            <h2>New flag</h2>
            <p>A flag releases a feature. It does not give access to data.</p>
            <FlagForm roles={roles} busy={busy} save={save} />
          </section>
          {!flags.length && <p>No flags yet.</p>}
          {flags.map((f) => (
            <section key={f.id}>
              <h2>{f.key}</h2>
              <p>{f.description}</p>
              <p><strong>{f.emergency_off ? "Emergency off" : f.enabled ? "On" : "Off"}</strong> · {targets(f)}</p>
              {editing === f.id ? (
                <><FlagForm key={f.version} flag={f} roles={roles} busy={busy} save={save} /><button onClick={() => edit(null)}>Close</button></>
              ) : (
                <div className="chips">
                  <button onClick={() => edit(f.id)}>Edit {f.key}</button>
                  {!f.emergency_off && f.enabled && <Confirm label="Turn off now" busy={busy} question={`Turn off ${f.key} for everyone?`} onConfirm={() => save({ ...f, emergency_off: true }, "Flag turned off for everyone")} />}
                </div>
              )}
            </section>
          ))}
        </>
      )}
    </Loaded>
  );
}
function FlagForm({ flag, roles, busy, save }) {
  const [problem, setProblem] = useState("");
  return (
    <>
      {problem && <div role="alert">{problem}</div>}
      <Form label={flag ? "Save flag" : "Create flag"} busy={busy} onSend={(values, form) => {
        const chosen = (name) => new FormData(form).getAll(name), organizations = values.organizations.split(/[\s,]+/).filter(Boolean).map(Number);
        if (organizations.some((id) => !Number.isInteger(id) || id < 1)) { setProblem("Enter organization numbers, separated by commas."); return false; }
        setProblem("");
        return save({
          ...(flag ? { id: flag.id, version: flag.version } : { key: values.key }), description: values.description, percentage: Number(values.percentage), organizations,
          enabled: values.enabled === "on", emergency_off: values.emergency_off === "on", environments: chosen("environments"), roles: chosen("roles"),
        }, "Flag saved");
      }}>
        {!flag && <Input name="key" label="Key (lowercase letters, digits and _)" pattern="[a-z][a-z0-9_]+" maxLength={60} required />}
        <Input name="description" label="Description" maxLength={300} defaultValue={flag?.description} required />
        <Input name="percentage" type="number" label="Percentage of organizations" min={0} max={100} defaultValue={flag?.percentage ?? 0} required />
        <Input name="organizations" label="Organization numbers that always get it" defaultValue={flag?.organizations.join(", ")} />
        <fieldset style={wide}><legend>Environments (none means all)</legend><div className="chips">{environments.map((e) => <Check key={e} name="environments" value={e} label={words(e)} defaultChecked={flag?.environments.includes(e)} />)}</div></fieldset>
        <fieldset style={wide}><legend>Roles (none means all)</legend><div className="chips">{roles.map((r) => <Check key={r} name="roles" value={r} label={words(r)} defaultChecked={flag?.roles.includes(r)} />)}</div></fieldset>
        <Check name="enabled" label="On" defaultChecked={flag?.enabled} />
        {flag && <Check name="emergency_off" label="Emergency off" defaultChecked={flag.emergency_off} />}
      </Form>
    </>
  );
}
