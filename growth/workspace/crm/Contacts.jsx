import { useCallback, useState } from "react";
import { noFilter } from "../common.js";
import { Field, Loaded, useCommand } from "../ui.jsx";
import { ImportContacts } from "./ImportContacts.jsx";
import { NewDeal } from "./NewDeal.jsx";
import { toCsv } from "./csv.js";
import { formBody, useAction, useDebounced } from "./hooks.js";
import { Problem } from "./parts.jsx";
import { Window } from "../shell/Dialog.jsx";
function ContactForm({ api, contact, onSaved, onDeleted, onClose }) {
  const { busy, error, perform } = useAction();
  return (
    <Window title={contact ? "Edit " + contact.name : "Add a contact"} onClose={onClose}>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = formBody(e.currentTarget);
          const saved = await perform(() => api("crm_save_contact", contact ? { ...body, id: contact.id } : body));
          if (saved) onSaved(body.name, saved.similar || []);
        }}
      >
        <Field data-first name="name" label="Name" maxLength={120} defaultValue={contact?.name} />
        <Field name="company" label="Company (optional)" maxLength={120} required={false} defaultValue={contact?.company} />
        <Field
          name="email"
          label="Email (optional)"
          type="email"
          maxLength={180}
          required={false}
          defaultValue={contact?.email ?? ""}
        />
        <Field
          name="phone"
          label="Phone (optional)"
          type="tel"
          maxLength={30}
          required={false}
          defaultValue={contact?.phone ?? ""}
        />
        <Field
          name="tags"
          label="Tags, separated by commas (optional)"
          maxLength={320}
          required={false}
          defaultValue={contact?.tags?.join(", ")}
        />
        <Problem>{error}</Problem>
        <button disabled={busy}>Save contact</button>
      </form>
      {contact && (
        <details>
          <summary>Delete this contact</summary>
          <p>
            {contact.deals
              ? "Name, company, email, phone and tags are erased. The deals and their notes stay, so check the notes for personal data."
              : "The contact is deleted."}{" "}
            Nobody can undo this.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await perform(() => api("crm_delete_contact", { id: contact.id }))) onDeleted(contact.name);
            }}
          >
            Delete {contact.name}
          </button>
        </details>
      )}
    </Window>
  );
}
function ContactDeal({ api, ...rest }) {
  const { data } = useCommand(api, "crm_tasks");
  return data && <NewDeal api={api} team={data.team} {...rest} />;
}
export function Contacts({ api, move, filter }) {
  const [text, setText] = useState(filter?.q || "");
  const [page, setPage] = useState(0);
  const [route, setRoute] = useState(filter);
  const [open, setOpen] = useState(null);
  const [notice, setNotice] = useState(null);
  const file = useAction();
  if (filter !== route) {
    setRoute(filter);
    setText(filter?.q || "");
    setPage(0);
  }
  const q = useDebounced(text.trim());
  const state = useCommand(api, "crm_contacts", { q, page });
  const close = useCallback(() => setOpen(null), []);
  const save = () =>
    file.perform(async () => {
      const { contacts } = await api("crm_export", {});
      const url = URL.createObjectURL(
        new Blob(["\uFEFF" + toCsv(["name", "company", "email", "phone", "tags", "source"], contacts)], { type: "text/csv" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "circumuniverse-contacts.csv";
      link.click();
      URL.revokeObjectURL(url);
      setNotice({
        text:
          contacts.length.toLocaleString("en-IN") +
          " contacts exported." +
          (contacts.length === 5000 ? " One file holds 5,000 at most, so later contacts are missing." : ""),
      });
    });
  return (
    <>
      <div className="tools">
        <label>
          Search contacts
          <input
            type="search"
            value={text}
            maxLength={100}
            onChange={(e) => {
              setText(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <div className="row">
          <button type="button" onClick={() => setOpen({ kind: "import" })}>
            Import CSV
          </button>
          <button type="button" disabled={file.busy} onClick={save}>
            Export CSV
          </button>
          <button type="button" className="primary" onClick={() => setOpen({ kind: "edit" })}>
            Add contact
          </button>
        </div>
      </div>
      <Problem>{file.error}</Problem>
      {notice && (
        <div role="status">
          {notice.text}
          {notice.similar?.length > 0 && (
            <>
              {" "}
              These contacts share the phone or company. Check that they are not the same person:
              <ul>
                {notice.similar.map((s) => (
                  <li key={s.id}>{s.company && s.company !== s.name ? s.name + ", " + s.company : s.name}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      <Loaded
        state={state}
        empty={({ contacts }) =>
          !contacts.length &&
          !page && (
            <section className="empty">
              <h2>{q ? "No contact matches “" + q + "”" : "No contacts yet"}</h2>
              <p>
                {q
                  ? "Try a name, company, email, phone or tag."
                  : "Buyers who contact you are added here. You can also add people or import a CSV file."}
              </p>
              {q && (
                <button type="button" onClick={() => setText("")}>
                  Clear search
                </button>
              )}
            </section>
          )
        }
      >
        {({ contacts, more }) => (
          <>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <div className="scroll sheet" role="region" aria-label="Contact list" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    {["Name", "Company", "Email", "Phone", "Tags", "Deals"].map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {contacts.map((c) => (
                    <tr key={c.id}>
                      <th scope="row">{c.name}</th>
                      <td>{c.company}</td>
                      <td>{c.email && <a href={"mailto:" + c.email}>{c.email}</a>}</td>
                      <td className="tight">{c.phone}</td>
                      <td>{c.tags.join(", ")}</td>
                      <td>{c.deals}</td>
                      <td className="tight">
                        <button type="button" onClick={() => setOpen({ kind: "edit", contact: c })}>
                          Edit<span className="hidden"> {c.name}</span>
                        </button>
                        <button type="button" onClick={() => setOpen({ kind: "deal", contact: c })}>
                          Add deal<span className="hidden"> with {c.name}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(page > 0 || more) && (
              <div className="row after">
                <button type="button" disabled={!page || state.loading} onClick={() => setPage(page - 1)}>
                  Previous 50
                </button>
                <span>Page {page + 1}</span>
                <button type="button" disabled={!more || state.loading} onClick={() => setPage(page + 1)}>
                  Next 50
                </button>
              </div>
            )}
          </>
        )}
      </Loaded>
      {open?.kind === "edit" && (
        <ContactForm
          api={api}
          contact={open.contact}
          onClose={close}
          onSaved={(name, similar) => {
            setOpen(null);
            setNotice({ text: name + " saved.", similar });
            state.reload();
          }}
          onDeleted={(name) => {
            setOpen(null);
            setNotice({ text: name + " deleted." });
            state.reload();
          }}
        />
      )}
      {open?.kind === "deal" && (
        <ContactDeal
          api={api}
          contact={open.contact}
          onClose={close}
          onSaved={(id) => move("Pipeline", { ...noFilter, deal: id })}
        />
      )}
      {open?.kind === "import" && (
        <ImportContacts
          api={api}
          onClose={close}
          onDone={() => {
            setPage(0);
            state.reload();
          }}
        />
      )}
    </>
  );
}
