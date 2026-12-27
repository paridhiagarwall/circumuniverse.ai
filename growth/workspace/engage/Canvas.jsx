// Loaded only when a person opens the canvas. The step list edits the same graph with the keyboard.
import { useEffect } from "react";
import { Background, Controls, Handle, Position, ReactFlow, useNodesState } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { linksOf, positions, stepTitle, updateStep } from "./graph.js";
function Step({ data }) {
  return (
    <div className={"canvas-step " + data.type}>
      <Handle type="target" position={Position.Top} />
      {data.title}
      {data.links.map((link, n) => <Handle key={link} type="source" id={link} position={Position.Bottom} style={data.links.length > 1 ? { left: n ? "75%" : "25%" } : undefined} />)}
    </div>
  );
}
const nodeTypes = { step: Step };
export default function Canvas({ graph, onChange, onSelect, readOnly }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  useEffect(() => {
    const place = positions(graph);
    // Keep the measured size of known steps, so the canvas does not flicker.
    setNodes((old) => graph.nodes.map((s) => ({
      ...old.find((o) => o.id === s.id), id: s.id, type: "step", position: place.get(s.id), deletable: false,
      ariaLabel: stepTitle(graph, s.id), data: { type: s.type, links: linksOf(s), title: (s.id === graph.start ? "Start · " : "") + stepTitle(graph, s.id) },
    })));
  }, [graph, setNodes]);
  const edges = graph.nodes.flatMap((s) => linksOf(s).filter((link) => s[link]).map((link) => ({ id: s.id + ":" + link, source: s.id, sourceHandle: link, target: s[link], label: link === "next" ? undefined : link })));
  return (
    <div className="canvas">
      <ReactFlow
        aria-label="Journey canvas" nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} fitView minZoom={0.2}
        nodesDraggable={!readOnly} nodesConnectable={!readOnly} edgesFocusable={!readOnly} preventScrolling={false}
        colorMode={document.documentElement.dataset.theme === "dark" ? "dark" : "light"}
        onNodeClick={(_, node) => onSelect(node.id)}
        onNodeDragStop={(_, node) => !readOnly && onChange(updateStep(graph, node.id, { x: Math.round(node.position.x), y: Math.round(node.position.y) }))}
        onConnect={({ source, target, sourceHandle }) => onChange(updateStep(graph, source, { [sourceHandle ?? "next"]: target }))}
        onEdgesDelete={(gone) => !readOnly && onChange(gone.reduce((g, e) => updateStep(g, e.source, { [e.sourceHandle]: "" }), graph))}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
