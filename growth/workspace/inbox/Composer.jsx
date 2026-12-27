import { useRef, useState } from "react";
const MAX = 1048576;
const base64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1] ?? "");
  reader.onerror = () => reject(Error("The browser could not read this file"));
  reader.readAsDataURL(file);
});
export function Composer({ api, thread, sent }) {
  const [files, setFiles] = useState([]), [text, write] = useState(""), [busy, wait] = useState(false), [error, fail] = useState("");
  // One key for one message. A retry after a lost answer cannot send it twice.
  const key = useRef(null), field = useRef(null);
  async function work(task) {
    wait(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail(e instanceof TypeError ? "Connection interrupted. Try again." : e.message);
    } finally {
      wait(false);
    }
  }
  const attach = (input) => work(async () => {
    const chosen = [...input.files];
    input.value = "";
    if (files.length + chosen.length > 3) throw Error("Attach up to 3 files");
    if (chosen.some((f) => f.size > MAX)) throw Error("Each file can have up to 1 MB");
    for (const file of chosen) {
      const saved = await api("file_upload", { name: file.name, data: await base64(file) });
      setFiles((list) => [...list, saved]);
    }
  });
  const send = (e) => {
    e.preventDefault();
    return work(async () => {
      key.current ??= crypto.randomUUID();
      await api("thread_send", { id: thread, body: text.trim(), files: files.map((f) => f.id), key: key.current });
      key.current = null;
      write("");
      setFiles([]);
      await sent();
      field.current?.focus();
    });
  };
  const change = (value) => { key.current = null; write(value); };
  return (
    <form onSubmit={send} aria-label="Write a message">
      <label>Message<textarea ref={field} value={text} maxLength={1000} required={!files.length} onChange={(e) => change(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !busy) e.currentTarget.form.requestSubmit(); }} /></label>
      {files.length > 0 && <ul className="items" aria-label="Files to send">{files.map((f) => <li key={f.id}><span>{f.name}</span><button type="button" className="plain" aria-label={"Remove " + f.name} onClick={() => { key.current = null; setFiles(files.filter((x) => x.id !== f.id)); }}>Remove</button></li>)}</ul>}
      <div className="fields">
        <label>Attach files (PDF, PNG, JPEG or WebP, up to 1 MB each)<input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" disabled={busy || files.length >= 3} onChange={(e) => attach(e.target)} /></label>
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : "Send"}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
