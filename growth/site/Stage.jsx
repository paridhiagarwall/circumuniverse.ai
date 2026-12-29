import React, { useEffect, useRef, useState } from "react";

// The still picture shows first, and stays if WebGL is missing or fails.
function Still() {
  const boxes = [];
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4 - (y === 3 ? 2 : 0); x++)
      for (let z = 0; z < 3; z++) boxes.push([200 + (x - z) * 46, 300 + (x + z) * 25 - y * 48, (x * 3 + y * 5 + z * 7) % 11]);
  boxes.sort((a, b) => a[1] - b[1]);
  return (
    <svg className="stage-still" viewBox="0 0 460 460" aria-hidden="true">
      {boxes.map(([x, y, n], i) => (
        <g key={i} transform={`translate(${x} ${y})`} className={n === 3 ? "carton teal" : n === 8 ? "carton yellow" : "carton"}>
          <path className="top" d="M0-50 45-25 0 0-45-25z" />
          <path className="left" d="M-45-25 0 0v46l-45-25z" />
          <path className="right" d="M45-25 0 0v46l45-25z" />
        </g>
      ))}
    </svg>
  );
}
// The canvas stays fixed behind the page. Opaque sections cover it, and the last section shows it again.
export function Stage({ still, theme }) {
  const canvas = useRef(), scene = useRef(), wanted = useRef({ still, theme, stage: 0, active: true });
  const [ready, setReady] = useState(false);
  wanted.current.still = still;
  wanted.current.theme = theme;
  useEffect(() => {
    let gone = false;
    // Phones keep the still picture until the visitor scrolls or touches. The 3D story follows scrolling,
    // so it costs nothing before that. Weak devices and data saving keep the picture.
    const phone = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
    if (phone && (navigator.connection?.saveData || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2)) return;
    const start = async () => {
      try {
        const { createScene } = await import("./scene.js");
        if (gone) return;
        const made = createScene(canvas.current, { still: wanted.current.still, light: phone, onFail: (lost) => setReady(!lost) });
        scene.current = made;
        made.setTheme(wanted.current.theme === "dark");
        made.setActive(wanted.current.active);
        made.setStage(wanted.current.stage);
        await made.ready;
        if (!gone) setReady(true);
      } catch {
        /* The still picture remains. */
      }
    };
    let idle;
    const signals = ["scroll", "pointerdown", "touchstart", "keydown"];
    const forget = () => signals.forEach((name) => removeEventListener(name, wait));
    function wait() {
      forget();
      idle = window.requestIdleCallback ? requestIdleCallback(start, { timeout: 700 }) : setTimeout(start, 200);
    }
    // A restored scroll position means that the story is already in use.
    if (phone && scrollY < 8) signals.forEach((name) => addEventListener(name, wait, { passive: true }));
    else wait();
    return () => {
      gone = true;
      forget();
      window.cancelIdleCallback ? cancelIdleCallback(idle) : clearTimeout(idle);
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, []);
  useEffect(() => scene.current?.setStill(still), [still]);
  useEffect(() => scene.current?.setTheme(theme === "dark"), [theme]);
  useEffect(() => {
    const story = document.getElementById("story"), finale = document.getElementById("finale");
    let queued = 0;
    const measure = () => {
      queued = 0;
      const view = innerHeight, box = story.getBoundingClientRect(), end = finale.getBoundingClientRect();
      const inFinale = end.top < view;
      // Each of the five panels is one view tall, so scroll distance maps to one formation per panel.
      const panel = box.height / 5;
      wanted.current.stage = inFinale ? 5 : Math.min(4, Math.max(0, -box.top / panel));
      wanted.current.active = box.bottom > 0 || inFinale;
      scene.current?.setStage(wanted.current.stage);
      scene.current?.setActive(wanted.current.active);
    };
    const request = () => (queued ||= requestAnimationFrame(measure));
    measure();
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", request);
    return () => {
      cancelAnimationFrame(queued);
      removeEventListener("scroll", request);
      removeEventListener("resize", request);
    };
  }, []);
  return (
    <div className={"stage" + (ready ? " ready" : "")} aria-hidden="true">
      <Still />
      <canvas ref={canvas} />
    </div>
  );
}
