import { useState } from "react";
import { StageMark } from "../StageMark.jsx";
import { Field } from "../ui.jsx";
import { useAction } from "./hooks.js";
import { Problem } from "./parts.jsx";
import { Window } from "../shell/Dialog.jsx";
import { targets } from "./stages.js";
// The keyboard and touch way to move a deal. A drop on Won or Lost also asks here.
export function MoveDialog({ deal, to, send, onClose }) {
  const [stage, setStage] = useState(to || "");
  const { busy, error, perform } = useAction();
  return (
    <Window title={"Move " + deal.title} onClose={onClose}>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const reason = new FormData(e.currentTarget).get("reason") || undefined;
          await perform(() => send(deal, stage, reason));
        }}
      >
        <fieldset className="stage-choice">
          <legend>New stage</legend>
          {targets(deal.stage).map((s, i) => (
            <label key={s}>
              <input
                type="radio"
                name="stage"
                value={s}
                required
                checked={stage === s}
                data-first={(stage ? stage === s : !i) || undefined}
                onChange={() => setStage(s)}
              />
              <StageMark stage={s} />
            </label>
          ))}
        </fieldset>
        {stage === "lost" && <Field name="reason" label="Reason for losing this deal" maxLength={300} />}
        {stage === "won" && <p className="whole">A won deal is final. You cannot move it again.</p>}
        <Problem>{error}</Problem>
        <button disabled={busy}>Move deal</button>
      </form>
    </Window>
  );
}
