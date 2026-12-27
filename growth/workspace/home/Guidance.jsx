import { Loaded, useCommand } from "../ui.jsx";
// One choice for the whole business. Only the person who runs the account can change it.
export function Guidance({ me, api, act, busy }) {
  const state = useCommand(api, "guidance_preference");
  const mayChange = ["owner", "buyer"].includes(me.role);
  return (
    <section>
      <h2>Guidance</h2>
      <p>
        Guidance notices suggest a next step, for example to answer an inquiry. Notices about inquiries, quotations, orders and
        messages always arrive.
      </p>
      <Loaded state={state}>
        {({ on }) =>
          mayChange ? (
            <label className="consent">
              <input
                type="checkbox"
                role="switch"
                checked={on}
                disabled={busy}
                onChange={async (e) => {
                  const next = e.target.checked;
                  const done = await act("guidance_preference", { on: next }, null, next ? "Guidance is on" : "Guidance is off");
                  if (done) state.reload();
                }}
              />
              Send guidance to my business
            </label>
          ) : (
            <p>Guidance is {on ? "on" : "off"}. The owner of your business can change this.</p>
          )
        }
      </Loaded>
    </section>
  );
}
