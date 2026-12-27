import { useState } from "react";
import "../procurement/procurement.css";
import { Loaded, useCommand } from "../ui.jsx";
function Choices({ data, run, busy, reload }) {
  const [off, set] = useState(() => data.kinds.filter((k) => !k.on).map((k) => k.kind));
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (await run("save_preferences", { off }, null, "Preferences saved")) reload(); }}>
      <fieldset>
        <legend>Notices in the workspace</legend>
        {data.kinds.map((k) => <label className="pick" key={k.kind}>
          <input type="checkbox" checked={k.locked || !off.includes(k.kind)} disabled={k.locked} onChange={(e) => set(e.target.checked ? off.filter((x) => x !== k.kind) : [...off, k.kind])} />
          <span>{k.label}{k.locked && <small>Always on</small>}</span>
        </label>)}
      </fieldset>
      <button className="primary" disabled={busy}>Save preferences</button>
    </form>
  );
}
export function Preferences({ api, run, busy }) {
  const state = useCommand(api, "preferences");
  return (
    <div className="trade">
      <section aria-labelledby="notices-title">
        <h2 id="notices-title">Your notices</h2>
        <p>This choice is yours only. Your colleagues keep their own.</p>
        <Loaded state={state}>{(data) => <Choices data={data} run={run} busy={busy} reload={state.reload} />}</Loaded>
      </section>
      <section aria-labelledby="channels-title">
        <h2 id="channels-title">Channels</h2>
        <Loaded state={state}>{(data) => <ul className="items">{data.channels.map((c) => <li key={c.name}><span>{c.name}</span><span className="tag">{c.available ? "On" : "Not available"}</span></li>)}</ul>}</Loaded>
      </section>
    </div>
  );
}
