import { stageNames } from "./common.js";
// A carton that fills as the deal moves on. The shape carries the meaning, and the name is always beside it.
const faces = {
  top: "M12 2.5 21 7.2 12 12 3 7.2z",
  left: "M3 7.2 12 12v9.5l-9-4.8z",
  right: "M21 7.2 12 12v9.5l9-4.8z",
};
const filled = {
  new: [],
  contacted: [],
  qualified: ["left"],
  quoted: ["left", "right"],
  negotiation: ["left", "right", "top"],
  won: ["left", "right", "top"],
  lost: [],
};
export function StageMark({ stage, bare }) {
  return (
    <span className={"stage stage-" + stage}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        {Object.entries(faces).map(([face, d]) => (
          <path key={face} d={d} className={filled[stage]?.includes(face) ? face : "open"} />
        ))}
        {stage === "won" && <path className="mark" d="m7.6 7.2 3.3 2 5.6-4" />}
        {stage === "lost" && <path className="mark" d="m4 4 16 16M20 4 4 20" />}
      </svg>
      {!bare && (stageNames[stage] || stage)}
    </span>
  );
}
