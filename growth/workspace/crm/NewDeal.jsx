import { useState } from "react";
import { Loaded, useCommand } from "../ui.jsx";
import { formBody, useAction, useDebounced } from "./hooks.js";
import { DealFields, Problem } from "./parts.jsx";
import { Window } from "../shell/Dialog.jsx";
function ContactChoice({ api }) {
  const [q, setQ] = useState("");
  const state = useCommand(api, "crm_contacts", { q: useDebounced(q) });
  return (
    <>
      <label className="whole">
        Find a contact
        <input data-first type="search" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="whole">
        <Loaded
          state={state}
          empty={(d) => !d.contacts.length && <p>No contact matches. Add the person on the Contacts page first.</p>}
        >
          {({ contacts, more }) => (
            <label>
              Contact{more ? " (first 50 matches)" : ""}
              <select name="contact" required>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {[c.name, c.company !== c.name && c.company, c.email].filter(Boolean).join(", ")}
                  </option>
                ))}
              </select>
            </label>
          )}
        </Loaded>
      </div>
    </>
  );
}
export function NewDeal({ api, team, contact, onSaved, onClose }) {
  const { busy, error, perform } = useAction();
  return (
    <Window title={contact ? "New deal with " + contact.name : "New deal"} onClose={onClose}>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = formBody(e.currentTarget);
          const saved = await perform(() => api("crm_save_deal", { ...body, contact: contact?.id ?? Number(body.contact) }));
          if (saved) onSaved(saved.id);
        }}
      >
        {!contact && <ContactChoice api={api} />}
        <DealFields team={team} />
        <Problem>{error}</Problem>
        <button disabled={busy}>Add deal</button>
      </form>
    </Window>
  );
}
