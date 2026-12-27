import { useEffect, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
// The browser keeps focus inside, closes on Escape and returns focus to the opener.
export function Dialog({ label, onClose, className = "", children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector("[data-first]")?.focus();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const dialog = ref.current;
    const cancel = (e) => {
      // A file input also sends cancel, and it bubbles.
      if (e.target !== dialog) return;
      e.preventDefault();
      onClose();
    };
    dialog.addEventListener("cancel", cancel);
    return () => dialog.removeEventListener("cancel", cancel);
  }, [onClose]);
  return (
    // Escape is the keyboard way to do what a click outside does.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <dialog ref={ref} aria-label={label} className={className} onMouseDown={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
// A dialog with a visible title and a close button.
export function Window({ title, onClose, className, children }) {
  return (
    <Dialog label={title} className={className} onClose={onClose}>
      <div className="dialog-head">
        <h2>{title}</h2>
        <button type="button" className="icon-button" onClick={onClose}>
          <X size={19} aria-hidden="true" />
          <span className="hidden">Close</span>
        </button>
      </div>
      {children}
    </Dialog>
  );
}
