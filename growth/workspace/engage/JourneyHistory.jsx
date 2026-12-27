import { useState } from "react";
import { Loaded, useCommand } from "../ui.jsx";
import { stepNames } from "./graph.js";
import { Select } from "./parts.jsx";
const time = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export function JourneyHistory({ api, id, onRestore }) {
  const [filter, setFilter] = useState(""), runs = useCommand(api, "journey_runs", { id, state: filter }), versions = useCommand(api, "journey_versions", { id });
  return (
    <>
      <section aria-label="Runs">
        <div className="bar"><h3>Runs · newest 50</h3><button className="quiet" onClick={runs.reload}>Refresh</button></div>
        <Select label="State" value={filter} onChange={setFilter} options={[{ value: "", label: "All" }, "active", "done", "exited", "failed"]} />
        <Loaded state={runs} empty={(d) => !d.runs.length && <p>No runs.</p>}>
          {(d) => (
            <ul className="thread">
              {d.runs.map((r) => (
                <li key={r.id}>
                  <strong>{r.name}</strong> · {r.state} · version {r.version} · started {time(r.started)}
                  {r.state === "active" ? ` · next check ${time(r.due)}` : ""}{r.reason ? " · " + r.reason : ""}{r.attempts ? ` · attempt ${r.attempts} of 5` : ""}
                  {r.path.length > 0 && <details><summary>{r.path.length} steps</summary><ol>{r.path.map((p, n) => <li key={n}>{stepNames[p.type]}: {p.outcome} · {time(p.at)}</li>)}</ol></details>}
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </section>
      <section aria-label="Versions">
        <h3>Published versions</h3>
        <Loaded state={versions} empty={(d) => !d.versions.length && <p>Not published yet.</p>}>
          {(d) => (
            <ul className="thread">
              {d.versions.map((v) => (
                <li key={v.version} className="row">
                  <span>Version {v.version} · {time(v.at)} · member {v.publisher} · {v.graph.nodes.length} steps</span>
                  {onRestore && <button className="quiet" aria-label={"Copy version " + v.version + " to the draft"} onClick={() => onRestore(v.graph)}>Copy to draft</button>}
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </section>
    </>
  );
}
