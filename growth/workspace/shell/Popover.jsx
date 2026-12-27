import { useEffect, useRef, useState } from "react";
// A button that shows a small panel. Escape, a click outside or leaving by Tab closes it.
export function Popover({ button, className, title, children }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null),
    opener = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => !root.current?.contains(e.target) && setOpen(false);
    const key = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="popover" ref={root}>
      <button type="button" ref={opener} className={className} title={title} aria-expanded={open} onClick={() => setOpen(!open)}>
        {button}
      </button>
      {open && <div className="popover-panel">{children(() => setOpen(false))}</div>}
    </div>
  );
}
