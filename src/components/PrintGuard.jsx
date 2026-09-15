import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Deterrent only — not real protection. A CSR app's rendered HTML is always
// fully present in the browser regardless of any of this; none of it stops
// view-source, curl, disabling JS, or a user who opens devtools through the
// browser's own menu instead of a keyboard shortcut. This only raises
// friction for a casual user, same caveat as every client-side "protection".
export default function PrintGuard() {
  const { pathname } = useLocation();
  const printAllowed = pathname.startsWith('/invoice');

  useEffect(() => {
    if (printAllowed) {
      document.documentElement.setAttribute('data-print-allowed', 'true');
    } else {
      document.documentElement.removeAttribute('data-print-allowed');
    }
  }, [printAllowed]);

  useEffect(() => {
    // Right-click is left alone on links/images — blocking it there would
    // also take away legitimate browser features like "open link in new
    // tab" and "copy link address", not just view-source/save-as.
    const blockContextMenu = (e) => {
      if (e.target.closest('a, img')) return;
      e.preventDefault();
    };

    const blockKeys = (e) => {
      const key = e.key?.toLowerCase();
      const ctrlOrCmd = e.ctrlKey || e.metaKey;

      // Ctrl/Cmd+P: only block off the Invoice page — the print CSS above is
      // the real backstop either way, this just skips the dialog entirely.
      if (ctrlOrCmd && key === 'p' && !printAllowed) {
        e.preventDefault();
        return;
      }
      // View source / save page as
      if (ctrlOrCmd && (key === 'u' || key === 's')) {
        e.preventDefault();
        return;
      }
      // DevTools
      if (
        key === 'f12' ||
        (ctrlOrCmd && e.shiftKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', blockContextMenu);
    document.addEventListener('keydown', blockKeys);
    return () => {
      document.removeEventListener('contextmenu', blockContextMenu);
      document.removeEventListener('keydown', blockKeys);
    };
  }, [printAllowed]);

  return null;
}
