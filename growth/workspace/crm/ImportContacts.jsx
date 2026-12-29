import { useState } from "react";
import { batchSize, readContacts } from "./csv.js";
import { explain } from "./hooks.js";
import { Problem } from "./parts.jsx";
import { Window } from "../shell/Dialog.jsx";
const shown = 5;
export function ImportContacts({ api, onDone, onClose }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [report, setReport] = useState(null);
  async function read(e) {
    const picked = e.target.files[0];
    setFile(null);
    setError("");
    if (!picked) return;
    if (picked.size > 3000000) return setError("Use a CSV file up to 3 MB.");
    const result = readContacts(await picked.text());
    if (result.error) setError(result.error);
    else setFile(result.contacts);
  }
  async function send(e) {
    e.preventDefault();
    const sum = { added: 0, duplicates: 0, invalid: [] };
    setError("");
    for (let at = 0; at < file.length; at += batchSize) {
      setProgress(at);
      try {
        const part = await api("crm_import", { permission: true, contacts: file.slice(at, at + batchSize) });
        sum.added += part.added;
        sum.duplicates += part.duplicates;
        sum.invalid.push(...part.invalid.map((n) => n + at));
      } catch (problem) {
        setError(
          "The import stopped after " +
            at +
            " rows. " +
            explain(problem) +
            " You can import the same file again. Contacts with a known email are skipped.",
        );
        setProgress(null);
        if (at) onDone();
        return;
      }
    }
    setProgress(null);
    setReport(sum);
    onDone();
  }
  if (report)
    return (
      <Window title="Import finished" onClose={onClose}>
        <dl className="stats">
          <div>
            <dt>Added</dt>
            <dd>{report.added}</dd>
          </div>
          <div>
            <dt>Already known</dt>
            <dd>{report.duplicates}</dd>
          </div>
          <div>
            <dt>Not valid</dt>
            <dd>{report.invalid.length}</dd>
          </div>
        </dl>
        {report.invalid.length > 0 && (
          <p>
            Check the name, email and phone in {report.invalid.length === 1 ? "row" : "rows"}{" "}
            {report.invalid.slice(0, 30).join(", ")}
            {report.invalid.length > 30 ? " and more" : ""}. Row 1 is the first contact below the header.
          </p>
        )}
        <button type="button" className="primary" onClick={onClose}>
          Done
        </button>
      </Window>
    );
  return (
    <Window title="Import contacts" onClose={onClose}>
      <p>Use a CSV file with a header row. The columns are name, company, email, phone and tags. Only the name is required.</p>
      <label>
        CSV file
        <input data-first type="file" accept=".csv,text/csv" disabled={progress !== null} onChange={read} />
      </label>
      <Problem>{error}</Problem>
      {file && (
        <form className="fields" onSubmit={send}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
          <div className="scroll whole" role="region" aria-label="First rows of the file" tabIndex={0}>
            <table>
              <caption>
                {file.length.toLocaleString("en-IN")} {file.length === 1 ? "contact" : "contacts"} in this file
                {file.length > shown ? ", first " + shown + " shown" : ""}
              </caption>
              <thead>
                <tr>
                  {["Name", "Company", "Email", "Phone", "Tags"].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {file.slice(0, shown).map((row, i) => (
                  <tr key={i}>
                    <td>{row.name || "Missing"}</td>
                    <td>{row.company}</td>
                    <td>{row.email}</td>
                    <td>{row.phone}</td>
                    <td>{row.tags}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="consent">
            <input type="checkbox" required />
            These people agreed that my business may store their details
          </label>
          <button disabled={progress !== null}>
            {progress === null ? "Import contacts" : "Importing, " + progress + " of " + file.length}
          </button>
        </form>
      )}
    </Window>
  );
}
