// Pure helpers for journey graphs and rules. The form and the canvas both edit this structure, and the engine runs it.
export const stepNames = { delay: "Wait", condition: "Condition", message: "Message", task: "Staff follow-up", exit: "End" };
export const linksOf = (node) => (node.type === "condition" ? ["yes", "no"] : node.type === "exit" ? [] : ["next"]);
export const words = (text) => String(text ?? "").replaceAll("_", " ");
export const newGraph = () => ({ trigger: { type: "event", event: "business_verified", once: true }, start: "end", nodes: [{ id: "end", type: "exit" }] });
export const newCondition = () => ({ field: "kind", op: "is", value: "supplier" });
const blank = {
  delay: { hours: 24 },
  condition: { rule: newCondition() },
  message: { title: "", body: "", page: "Dashboard" },
  task: { title: "" },
  exit: {},
};
// A new step goes in front of the end step, so a simple journey needs no manual links.
export function addStep(graph, type) {
  let n = graph.nodes.length;
  while (graph.nodes.some((s) => s.id === "s" + n)) n++;
  const id = "s" + n, end = graph.nodes.find((s) => s.type === "exit")?.id ?? "";
  const step = { id, type, ...structuredClone(blank[type]) };
  for (const link of linksOf(step)) step[link] = end;
  if (type === "exit") return { ...graph, nodes: [...graph.nodes, step] };
  const last = graph.nodes.findLast((s) => s.type !== "exit" && linksOf(s).some((link) => s[link] === end));
  const nodes = graph.nodes.map((s) => (s === last ? { ...s, [linksOf(s).find((link) => s[link] === end)]: id } : s));
  const place = nodes.findLastIndex((s) => s.type !== "exit") + 1;
  return { ...graph, start: last ? graph.start : id, nodes: [...nodes.slice(0, place), step, ...nodes.slice(place)] };
}
export function removeStep(graph, id) {
  const gone = graph.nodes.find((s) => s.id === id), after = gone[linksOf(gone)[0]] ?? "", target = after === id ? "" : after;
  return {
    ...graph,
    start: graph.start === id ? target : graph.start,
    nodes: graph.nodes.filter((s) => s.id !== id).map((s) => {
      const copy = { ...s };
      for (const link of linksOf(s)) if (copy[link] === id) copy[link] = target;
      return copy;
    }),
  };
}
export const updateStep = (graph, id, change) => ({ ...graph, nodes: graph.nodes.map((s) => (s.id === id ? { ...s, ...change } : s)) });
export const stepTitle = (graph, id) => {
  const place = graph.nodes.findIndex((s) => s.id === id), step = graph.nodes[place];
  return step ? `${place + 1}. ${stepNames[step.type] ?? step.type}${step.title ? ": " + step.title : step.type === "delay" ? ` ${step.hours ?? "?"} hours` : ""}` : "Not linked";
};
// Steps without a saved position go into rows by their distance from the start.
export function positions(graph) {
  const depth = new Map([[graph.start, 0]]), queue = [graph.start];
  while (queue.length) {
    const step = graph.nodes.find((s) => s.id === queue.shift());
    for (const link of step ? linksOf(step) : [])
      if (step[link] && !depth.has(step[link])) {
        depth.set(step[link], depth.get(step.id) + 1);
        queue.push(step[link]);
      }
  }
  const used = {};
  return new Map(graph.nodes.map((s) => {
    const row = depth.get(s.id) ?? Math.max(0, ...depth.values()) + 1, column = (used[row] = (used[row] ?? -1) + 1);
    return [s.id, Number.isFinite(s.x) && Number.isFinite(s.y) ? { x: s.x, y: s.y } : { x: column * 230, y: row * 120 }];
  }));
}
export function describeRule(rule, fields) {
  if (!rule) return "";
  const group = rule.all ?? rule.any;
  if (group) return group.map((part) => (part.all ?? part.any ? `(${describeRule(part, fields)})` : describeRule(part, fields))).join(rule.all ? " and " : " or ");
  if (rule.event) return `${words(rule.op)} ${words(rule.event)} in ${rule.days} days`;
  return `${fields[rule.field]?.label ?? rule.field} ${words(rule.op)} ${words(rule.value)}`;
}
