import { useId, useMemo } from "react";
import { Background, Controls, Handle, MarkerType, Position, ReactFlow } from "@xyflow/react";
import type { Edge, Node, NodeProps } from "@xyflow/react";

type DiagramItem = { id: string; label: string; detail?: string };
type DiagramLink = { from: string; to: string; label?: string };

export function EditorTabs({ tabs, active, onChange, label = "Editor views" }: {
  tabs: readonly string[];
  active: string;
  onChange: (tab: string) => void;
  label?: string;
}) {
  return <div className="node-editor-tabs layer-switch" role="group" aria-label={label}>
    {tabs.map((tab) => <button key={tab} type="button" aria-pressed={active === tab}
      onClick={() => onChange(tab)}>{tab}</button>)}
  </div>;
}

type DiagramNode = Node<Omit<DiagramItem, "id">, "editor-item">;

function DiagramCard({ data }: NodeProps<DiagramNode>) {
  return <div className="node-diagram-card">
    <Handle type="target" position={Position.Left} isConnectable={false} />
    <strong>{data.label}</strong>
    {data.detail && <small>{data.detail}</small>}
    <Handle type="source" position={Position.Right} isConnectable={false} />
  </div>;
}

const diagramTypes = { "editor-item": DiagramCard };

function diagramLayout(items: DiagramItem[], links: DiagramLink[], selected?: string): DiagramNode[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const following = new Map(items.map(({ id }) => [id, [] as string[]]));
  const incoming = new Map(items.map(({ id }) => [id, 0]));
  for (const { from, to } of links) {
    if (!byId.has(from) || !byId.has(to)) continue;
    following.get(from)?.push(to);
    incoming.set(to, (incoming.get(to) ?? 0) + 1);
  }
  const roots = items.filter(({ id }) => incoming.get(id) === 0).map(({ id }) => id);
  const depth = new Map<string, number>();
  const visit = (root: string) => {
    const queue = [root];
    depth.set(root, 0);
    for (let index = 0; index < queue.length; index++) {
      const here = queue[index];
      for (const next of following.get(here) ?? []) {
        if (depth.has(next)) continue;
        depth.set(next, Math.min(5, (depth.get(here) ?? 0) + 1));
        queue.push(next);
      }
    }
  };
  for (const root of [...roots, ...items.map(({ id }) => id)]) {
    if (!depth.has(root)) visit(root);
  }
  const rows = new Map<number, number>();
  return items.map(({ id, label, detail }) => {
    const column = depth.get(id) ?? 0;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    return { id, type: "editor-item", position: { x: column * 224, y: row * 95 }, data: { label, detail },
      ariaLabel: detail ? `${label}, ${detail}` : label, selected: id === selected };
  });
}

export function RelationDiagram({ nodes, edges, selected, onSelect, label }: {
  nodes: DiagramItem[];
  edges: DiagramLink[];
  selected?: string;
  onSelect?: (id: string) => void;
  label: string;
}) {
  const summaryId = useId();
  const items = useMemo(() => new Map(nodes.map((item) => [item.id, item])), [nodes]);
  const flowNodes = useMemo(() => diagramLayout(nodes, edges, selected), [nodes, edges, selected]);
  const links = edges.filter(({ from, to }) => items.has(from) && items.has(to));
  const flowEdges: Edge[] = links.map(({ from, to, label: text }, index) => ({
    id: `editor-link-${index}`, source: from, target: to, label: text,
    markerEnd: { type: MarkerType.ArrowClosed, color: "#a7c3df" }, style: { stroke: "#a7c3df" },
    labelStyle: { fill: "#d5e9fd", fontSize: 12 }, labelBgStyle: { fill: "#182438" },
  }));
  if (!nodes.length) return <p className="node-editor-empty">No connections are available.</p>;
  return <section className="node-editor-diagram" aria-label={label}>
    <div className="node-diagram-canvas" aria-describedby={summaryId}>
      <ReactFlow nodes={flowNodes} edges={flowEdges} nodeTypes={diagramTypes}
        nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
        elementsSelectable={false} deleteKeyCode={null} fitView fitViewOptions={{ maxZoom: 1, padding: 0.18 }}
        onNodeClick={onSelect && ((_event, node) => onSelect(node.id))}
        zoomOnScroll={false} minZoom={0.1}>
        <Background color="#3a5067" gap={21} />
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
    <details className="node-diagram-summary">
      <summary id={summaryId}>Diagram as a list</summary>
      <ul>{nodes.map(({ id, label: title, detail }) => <li key={id}>
        {onSelect ? <button type="button" className="draft-button" aria-pressed={id === selected}
          onClick={() => onSelect(id)}>{title}</button> : <strong>{title}</strong>}
        {detail && <> · {detail}</>}
        {links.some(({ from }) => from === id) && <ul>{links.filter(({ from }) => from === id).map(({ to, label: connection }, index) =>
          <li key={`${to}-${index}`}>{connection ?? "Connects to"} {items.get(to)?.label}</li>)}</ul>}
      </li>)}</ul>
    </details>
  </section>;
}
