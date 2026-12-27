import { useState } from "react";
import { Loaded, useCommand } from "./ui.jsx";
const limit = 1048576;
const size = (n) => (n < 1024 ? n + " B" : Math.round(n / 1024) + " KB");
const read = (file) =>
  new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result.split(",")[1]);
    reader.onerror = () => fail(Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
function Documents({ files, remove, busy }) {
  if (!files.length) return <p>No documents.</p>;
  return (
    <ul className="items">
      {files.map((f) => (
        <li key={f.id}>
          <a href={"/files/" + f.id} download={f.name}>
            {f.name} ({size(f.size)})
          </a>
          {remove && (
            <button type="button" className="plain" disabled={busy} aria-label={"Remove " + f.name} onClick={() => remove(f)}>
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
// The owner adds registration papers before the review. Only marketplace reviewers can open them.
export function VerificationDocuments({ api, run, busy }) {
  const state = useCommand(api, "evidence_list");
  const [error, fail] = useState("");
  async function add(input) {
    const file = input.files[0];
    input.value = "";
    fail("");
    if (!file) return;
    if (file.size > limit) return fail("Use a file of up to 1 MB");
    try {
      const data = await read(file);
      if (await run("evidence_upload", { name: file.name, data }, null, "Document added")) state.reload();
    } catch (e) {
      fail(e.message);
    }
  }
  const remove = async (f) => {
    if (await run("evidence_remove", { file: f.id }, null, "Document removed")) state.reload();
  };
  return (
    <section aria-label="Verification documents">
      <h2>Verification documents</h2>
      <p>Add up to 5 documents that show your business registration. Only marketplace reviewers can open them. The sandbox accepts synthetic files only.</p>
      <Loaded state={state}>{(d) => <Documents files={d.files} remove={remove} busy={busy} />}</Loaded>
      <label>
        Add a document (PDF, PNG, JPEG or WebP, up to 1 MB)
        <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => add(e.target)} />
      </label>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
// For the reviewer. The list loads when the person opens it.
export function ReviewDocuments({ api, org, name }) {
  const [open, show] = useState(false);
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Documents of {name}</summary>
      {open && <ReviewList api={api} org={org} />}
    </details>
  );
}
function ReviewList({ api, org }) {
  const state = useCommand(api, "evidence_list", { org });
  return <Loaded state={state}>{(d) => <Documents files={d.files} />}</Loaded>;
}
