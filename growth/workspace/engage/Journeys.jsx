import { useState } from "react";
import { draft } from "../common.js";
import { Loaded, useCommand } from "../ui.jsx";
import { words } from "./graph.js";
import { JourneyEditor } from "./JourneyEditor.jsx";
const channelNames = { in_app: "In the app", email: "Email", whatsapp: "WhatsApp", push: "Push" };
const summary = (j) => [words(j.status), j.version ? "version " + j.version : null, j.changed ? "draft has changes" : null, `${j.active} active`, `${j.total} runs`, j.failed ? `${j.failed} failed` : null].filter(Boolean).join(" · ");
export function Journeys({ api, me }) {
  const state = useCommand(api, "journeys_list"), [open, setOpen] = useState(null);
  return (
    <Loaded state={state}>
      {(list) => open ? (
        <>
          <button className="quiet" onClick={() => draft.leave() && setOpen(null)}>Back to journeys</button>
          <JourneyEditor key={open} id={open} api={api} me={me} list={list} onChanged={state.reload} onOpen={setOpen} />
        </>
      ) : (
        <>
          <div className="bar"><h2>Journeys</h2>{me.permissions.includes("engage.write") && <button onClick={() => setOpen("new")}>New journey</button>}</div>
          <section>
            <p>A journey guides customers with messages in the app and gives staff follow-ups. Templates start as drafts and send nothing until you publish them.</p>
            <p>Channels: {list.channels.map((c) => `${channelNames[c.name]} ${c.enabled ? "on" : "off"}`).join(" · ")}</p>
            <ul className="thread">
              {list.journeys.map((j) => (
                <li key={j.id} className="row">
                  <span><strong>{j.name}</strong><br /><small>{summary(j)}</small></span>
                  <button className="quiet" aria-label={"Open " + j.name} onClick={() => setOpen(j.id)}>Open</button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Loaded>
  );
}
