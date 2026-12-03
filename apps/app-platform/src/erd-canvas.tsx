import {
  Controls, Handle, Position, ReactFlow,
  useNodesState, useReactFlow, useUpdateNodeInternals,
} from "@xyflow/react";
import type { Edge, Node, NodeChangeset, NodeProps, XYPosition } from "@xyflow/react";
import { Database } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { designEdgeOptions } from "./design-canvas";
import { maxDraftCoordinate } from "./draft-data";
import type { ErdDocument, ErdTable } from "./erd-data";
import { accentedEdges, graphTone, NodeIcon } from "./graph-chrome";
import { erdCardWidth } from "./erd-layout";

export type TableNode = Node<{ table: ErdTable; foreignFields: ReadonlySet<string>; icon?: string }, "erd-table">;
const erdEdgeOptions = { ...designEdgeOptions, type: "default" };
const fitOptions = { padding: .22, maxZoom: 1 };

function erdFlow(document: ErdDocument, icons: ReadonlyMap<string, string>, selected?: string) {
  const owners = new Map(document.tables.flatMap((table) =>
    table.fields.map((field) => [field.id, { tableId: table.id, name: `${table.name}.${field.name}` }] as const)));
  const foreignFields = new Set(document.foreignKeys.map(({ sourceField }) => sourceField));
  const nodes: TableNode[] = document.tables.map((table) => ({
    id: table.id, type: "erd-table", position: { x: table.x, y: table.y },
    selected: table.id === selected, ariaLabel: `Table ${table.name}`, data: { table, foreignFields, icon: icons.get(table.id) },
    style: { width: erdCardWidth },
  }));
  const edges: Edge[] = document.foreignKeys.flatMap(({ id, sourceField, targetField }) => {
    const source = owners.get(sourceField);
    const target = owners.get(targetField);
    return source && target ? [{
      id, source: source.tableId, sourceHandle: sourceField, target: target.tableId, targetHandle: targetField,
      ariaLabel: `${source.name} references ${target.name}`,
    }] : [];
  });
  return { nodes, edges: accentedEdges(edges, selected, new Map(nodes.map(({ id }) => [id, "database"]))) };
}

function TableCard({ id, data }: NodeProps<TableNode>) {
  const { table, foreignFields } = data;
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, table.fields, updateInternals]);
  return (
    <div className="erd-card" {...graphTone("database")}>
      <div className="erd-card-title" data-icon-id={data.icon}>
        <NodeIcon tone="database" icon={data.icon} />
        <span title={table.name}>{table.name || "Untitled table"}</span>
      </div>
      {table.fields.length === 0 && <div className="erd-card-empty">No fields</div>}
      {table.fields.map((field) => (
        <div key={field.id} className="erd-card-field">
          {field.key !== "none" && <Handle id={field.id} type="target" position={Position.Right} isConnectable={false} />}
          <span className="erd-markers">
            {field.key === "primary" && <abbr title="Primary key">PK</abbr>}
            {field.key === "unique" && <abbr title="Unique key">UQ</abbr>}
            {foreignFields.has(field.id) && <abbr title="Foreign key">FK</abbr>}
          </span>
          <span className="erd-field-name" title={field.name}>{field.name || "Untitled field"}</span>
          <span className="erd-field-type">{field.type}</span>
          <Handle id={field.id} type="source" position={Position.Left} isConnectable={false} />
        </div>
      ))}
    </div>
  );
}

const erdNodeTypes = { "erd-table": TableCard };

export function ErdCanvas({ document, icons, viewport, selected, onSelect, onPlace, fitRequest, readOnly = false }: {
  document: ErdDocument;
  icons: ReadonlyMap<string, string>;
  viewport: RefObject<HTMLDivElement | null>;
  selected?: string;
  onSelect: (id?: string) => void;
  onPlace: (positions: ReadonlyMap<string, XYPosition>) => void;
  fitRequest: number;
  readOnly?: boolean;
}) {
  const projected = useMemo(() => erdFlow(document, icons, selected), [document, icons, selected]);
  const [nodes, setNodes, applyChanges] = useNodesState(projected.nodes);
  const flow = useReactFlow<TableNode>();
  const lastFit = useRef(0);

  useLayoutEffect(() => {
    setNodes((current) => {
      const byId = new Map(current.map((node) => [node.id, node]));
      return projected.nodes.map((node) => {
        const existing = byId.get(node.id);
        return existing ? { ...existing, ...node, position: existing.dragging ? existing.position : node.position } : node;
      });
    });
  }, [projected, setNodes]);

  useEffect(() => {
    if (fitRequest === lastFit.current) return;
    const frame = requestAnimationFrame(() => {
      lastFit.current = fitRequest;
      void flow.fitView(fitOptions);
    });
    return () => cancelAnimationFrame(frame);
  }, [fitRequest, flow]);

  function onNodesChange(changes: NodeChangeset<TableNode>) {
    // Keep React Flow's measured dimensions along with its transient drag positions.
    applyChanges(changes);
    const placed = new Map<string, XYPosition>();
    for (const change of changes) {
      if (change.type === "select" && change.selected) onSelect(change.id);
      if (change.type === "position" && !change.dragging && change.position) placed.set(change.id, change.position);
    }
    if (placed.size > 0) onPlace(placed);
  }

  return (
    <div className="viewport erd-viewport" ref={viewport} aria-label="ERD canvas">
      <ReactFlow nodes={nodes} edges={projected.edges} nodeTypes={erdNodeTypes} defaultEdgeOptions={erdEdgeOptions}
        onNodesChange={onNodesChange} onPaneClick={() => onSelect(undefined)}
        nodesDraggable={!readOnly} nodesConnectable={false} edgesReconnectable={false} edgesFocusable={false} deleteKeyCode={null}
        nodeExtent={[[-maxDraftCoordinate, -maxDraftCoordinate], [maxDraftCoordinate, maxDraftCoordinate]]}
        fitView fitViewOptions={fitOptions} minZoom={.18} maxZoom={2}>
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
      {nodes.length === 0 && <div className="erd-empty"><Database size={24} aria-hidden="true" /><p>{readOnly ? "No tables in this schema." : "Add a table to start your data model."}</p></div>}
    </div>
  );
}
