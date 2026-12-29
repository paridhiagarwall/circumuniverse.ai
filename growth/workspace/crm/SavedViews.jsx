import { useState } from "react";
import { Trash2 } from "lucide-react";
import { recall, remember } from "../common.js";
import { Popover } from "../shell/Popover.jsx";
import { Field } from "../ui.jsx";
// Views stay on this device. They hold filters only, never deals.
export function SavedViews({ me, current, apply }) {
  const key = "cu-views-" + me.id;
  const [views, setViews] = useState(() => {
    const saved = recall(key, []);
    return Array.isArray(saved) ? saved.filter((v) => typeof v?.name === "string").slice(0, 20) : [];
  });
  const store = (next) => {
    setViews(next);
    remember(key, next);
  };
  return (
    <Popover button={views.length ? "Saved views (" + views.length + ")" : "Saved views"}>
      {(close) => (
        <>
          {!views.length && <p>Set the filters you use often, then save them here. Views stay on this device.</p>}
          <ul className="views">
            {views.map((view) => (
              <li key={view.name}>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    apply(view);
                    close();
                  }}
                >
                  {view.name}
                </button>
                <button type="button" className="icon-button" onClick={() => store(views.filter((v) => v !== view))}>
                  <Trash2 size={16} aria-hidden="true" />
                  <span className="hidden">Delete view {view.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get("view").trim();
              if (!name) return;
              store([...views.filter((v) => v.name !== name), { ...current, name }].slice(-20));
              e.currentTarget.reset();
            }}
          >
            <Field name="view" label="Name for the current filters" maxLength={40} />
            <button>Save view</button>
          </form>
        </>
      )}
    </Popover>
  );
}
