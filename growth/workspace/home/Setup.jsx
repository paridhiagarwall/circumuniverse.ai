import { useState } from "react";
import { Circle, CircleCheck } from "lucide-react";
import { label } from "../../../backend/growth/plans.js";
import { chosenPlan, noFilter } from "../common.js";
import { useCommand } from "../ui.jsx";
// First steps. The server reads each one from records. The children show when no step list is on the page.
export function Setup({ api, act, busy, move, children }) {
  const { data, reload } = useCommand(api, "onboarding");
  const show = async (skip, message) => (await act("onboarding", { skip }, null, message)) && reload();
  if (!data) return null;
  if (!data.steps || data.percent === 100) return children;
  if (data.skipped)
    return (
      <>
        {children}
        <p>
          <button className="link" disabled={busy} onClick={() => show(false, "First steps are back")}>
            Show the first steps again
          </button>
        </p>
      </>
    );
  const left = data.steps.filter((s) => !s.done);
  return (
    <section className="setup">
      <h2>First steps</h2>
      <p>
        {data.steps.length - left.length} of {data.steps.length} done. Each step is ticked when the record exists.
      </p>
      <ol>
        {data.steps.map((s) => (
          <li key={s.step}>
            {s.done ? <CircleCheck size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}
            <span>
              {s.label}
              <small>{s.done ? "Done" : "To do"}</small>
            </span>
            {!s.done && (
              <button
                className={s === left[0] ? "primary" : undefined}
                aria-label={"Start: " + s.label}
                onClick={() => move(s.page)}
              >
                Start
              </button>
            )}
          </li>
        ))}
      </ol>
      <button className="plain" disabled={busy} onClick={() => show(true, "First steps are hidden")}>
        Hide this list
      </button>
    </section>
  );
}
export function ChosenPlan({ me, move }) {
  const [plan, setPlan] = useState(chosenPlan.get);
  if (!plan || me.role !== "owner" || me.kind !== "supplier" || me.plan !== "Free") return null;
  const forget = () => {
    chosenPlan.set(null);
    setPlan(null);
  };
  return (
    <section>
      <h2>You asked for the {label(plan)} plan</h2>
      <p>Your business is approved now. See the exact price and dates first. Nothing changes until you confirm.</p>
      <div className="row">
        <button
          className="primary"
          onClick={() => {
            move("Membership", { ...noFilter, plan });
          }}
        >
          See the {label(plan)} plan
        </button>
        <button className="plain" onClick={forget}>
          Stay on Free
        </button>
      </div>
    </section>
  );
}
