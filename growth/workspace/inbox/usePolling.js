import { useEffect, useRef } from "react";
// Asks again every 20 seconds, only while the tab is visible and the page is open. Coming back asks at once.
export function usePolling(work, wait = 20000) {
  const latest = useRef(work);
  useEffect(() => { latest.current = work; });
  useEffect(() => {
    let timer;
    const stop = () => clearInterval(timer);
    const start = () => { stop(); timer = setInterval(() => latest.current(), wait); };
    const change = () => { if (document.hidden) return stop(); latest.current(); start(); };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", change);
    return () => { stop(); document.removeEventListener("visibilitychange", change); };
  }, [wait]);
}
