import {
  Background, BaseEdge, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow,
} from "@xyflow/react";
import type { Edge, EdgeProps, Node, NodeChangeset, NodeProps } from "@xyflow/react";
import Elk from "elkjs/lib/elk-api.js";
import type { ELK, ElkPoint } from "elkjs/lib/elk-api.js";
import ElkWorker from "elkjs/lib/elk-worker.min.js?worker";
import { ArrowRight, ScanSearch, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { GraphGlyph } from "./graph-chrome";
import { entityIconFallback } from "./ontology-icons";
import type { OntologyDocument } from "./ontology-data";
import { layoutOntology } from "./ontology-layout";
import type { OntologyLayout, OntologyLink, PillSize } from "./ontology-layout";

export type OntologySelection = { kind: "entity" | "relationship"; id: string } | { kind: "new-relationship" };
type EntityNode = Node<{ name: string; icon: string; color?: string }, "ontology">;
type RelationshipEdge = Edge<{ sections: ElkPoint[][] }, "ontology">;
type LayoutRequest = { nodes: PillSize[]; links: OntologyLink[] };

function EntityPill({ data, selected }: NodeProps<EntityNode>) {
  const tint = data.color ? { "--graph-tone": data.color } as CSSProperties : undefined;
  return <div className="ontology-pill" data-selected={selected} data-tinted={!!tint} style={tint}>
    <Handle type="target" position={Position.Left} isConnectable={false} />
    <GraphGlyph id={data.icon} />
    <span>{data.name || "Untitled entity"}</span>
    <Handle type="source" position={Position.Right} isConnectable={false} />
  </div>;
}

function RelationshipPath({ id, markerEnd, style, data }: EdgeProps<RelationshipEdge>) {
  const path = data?.sections.map((points) =>
    points.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ")).join(" ");
  return path ? <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} interactionWidth={9} /> : null;
}

const nodeTypes = { ontology: EntityPill };
const edgeTypes = { ontology: RelationshipPath };
const fitOptions = { padding: 0.12, maxZoom: 0.92 };

function OntologyCanvas({ document, selection, onSelect, icons }: {
  document: OntologyDocument;
  selection: OntologySelection | undefined;
  onSelect: (selection: OntologySelection) => void;
  icons: ReadonlyMap<string, string>;
}) {
  const flow = useReactFlow<EntityNode, RelationshipEdge>();
  const [query, setQuery] = useState("");
  const [sizes, setSizes] = useState<Map<string, Omit<PillSize, "id">>>(new Map());
  const [layout, setLayout] = useState<OntologyLayout>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const engine = useRef<ELK | null>(null);
  const fitOnFirstLayout = useRef(true);
  const viewport = useRef<HTMLDivElement>(null);
  const connections = useMemo(() => {
    const fields = new Map(document.entities.flatMap((entity) => entity.attributes.map((field) =>
      [field.id, { entityId: entity.id, label: `${entity.name}.${field.name}` }] as const)));
    return document.relationships.flatMap((relationship) => {
      const source = fields.get(relationship.source);
      const target = fields.get(relationship.target);
      return source && target ? [{ ...relationship, from: source, to: target }] : [];
    });
  }, [document.entities, document.relationships]);

  const measurements = document.entities.flatMap(({ id }) => {
    const size = sizes.get(id);
    return size ? [{ id, ...size }] : [];
  });
  // Geometry changes with pill dimensions and endpoints. Style overrides and selection share the current layout.
  const request = measurements.length && measurements.length === document.entities.length
    ? JSON.stringify({
      nodes: measurements,
      links: connections.map(({ id, from, to }) => ({ id, source: from.entityId, target: to.entityId })),
    } satisfies LayoutRequest)
    : "";

  useEffect(() => () => {
    engine.current?.terminateWorker();
    engine.current = null;
  }, []);

  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    setError(false);
    const timer = window.setTimeout(() => {
      const { nodes, links } = JSON.parse(request) as LayoutRequest;
      async function place() {
        try {
          engine.current ??= new Elk({ workerFactory: () => new ElkWorker() });
          const result = await layoutOntology(engine.current, nodes, links);
          if (!cancelled) setLayout(result);
        } catch {
          if (!cancelled) setError(true);
        }
      }
      void place();
    }, 35);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [request, attempt]);

  useEffect(() => {
    const element = viewport.current;
    if (!layout || !element || !fitOnFirstLayout.current) return;
    let frame = 0;
    function fitWhenVisible() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!layout || !element?.clientWidth || !element.clientHeight || !fitOnFirstLayout.current) return;
        void flow.fitBounds({ x: 0, y: 0, width: layout.width, height: layout.height }, fitOptions);
        fitOnFirstLayout.current = false;
      });
    }
    const observer = new ResizeObserver(fitWhenVisible);
    observer.observe(element);
    fitWhenVisible();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [flow, layout]);

  function measure(changes: NodeChangeset<EntityNode>) {
    const measured = [...changes].flatMap((change) => change.type === "dimensions" && change.dimensions?.width && change.dimensions.height
      ? [{ id: change.id, width: change.dimensions.width, height: change.dimensions.height }] : []);
    if (!measured.length) return;
    setSizes((previous) => {
      const next = new Map(previous);
      let changed = false;
      for (const { id, width, height } of measured) {
        const current = next.get(id);
        if (current?.width === width && current.height === height) continue;
        next.set(id, { width, height });
        changed = true;
      }
      return changed ? next : previous;
    });
  }

  const selectedId = selection && "id" in selection ? selection.id : undefined;
  const search = query.trim().toLocaleLowerCase();
  const matches = (text: string) => text.toLocaleLowerCase().includes(search);
  const nodes: EntityNode[] = document.entities.map((entity) => {
    const pill = layout?.pills.get(entity.id);
    return {
      id: entity.id,
      type: "ontology",
      position: pill ? { x: pill.x, y: pill.y } : { x: 0, y: 0 },
      style: pill ? undefined : { visibility: "hidden" },
      zIndex: 2,
      selected: selection?.kind === "entity" && selectedId === entity.id,
      ariaLabel: entity.name,
      data: { name: entity.name, color: entity.color, icon: icons.get(entity.id) ?? entityIconFallback },
    };
  });
  const edges: RelationshipEdge[] = connections.flatMap(({ id, name, from, to }) => {
    const route = layout?.routes.get(id);
    if (!route || route.source !== from.entityId || route.target !== to.entityId) return [];
    const selected = selection?.kind === "relationship" && selectedId === id;
    const highlighted = selected || (selection?.kind === "entity" && (selectedId === from.entityId || selectedId === to.entityId));
    const color = selected ? "#d0f0ff" : highlighted ? "#8acfe9" : "#7894ad";
    return [{
      id, source: route.source, target: route.target, type: "ontology", data: { sections: route.sections },
      ariaLabel: `${name}. ${from.label} to ${to.label}`,
      selected, style: { stroke: color, strokeWidth: highlighted ? 2.5 : 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 13, height: 13 },
      zIndex: highlighted ? 1 : 0,
    }];
  });
  const entities = document.entities.filter(({ name, description }) => matches(`${name} ${description ?? ""}`));
  const relationships = connections.filter(({ name, from, to }) => matches(`${name} ${from.label} ${to.label}`));

  function revealEntity(id: string) {
    onSelect({ kind: "entity", id });
    const pill = layout?.pills.get(id);
    if (pill) void flow.setCenter(pill.x + pill.width / 2, pill.y + pill.height / 2, { zoom: 0.9, duration: 180 });
  }

  function revealRelationship(id: string, source: string, target: string) {
    onSelect({ kind: "relationship", id });
    const points = layout?.routes.get(id)?.sections.flat();
    const from = layout?.pills.get(source);
    const to = layout?.pills.get(target);
    if (!points?.length || !from || !to) return;
    const x = Math.min(from.x, to.x, ...points.map((p) => p.x));
    const y = Math.min(from.y, to.y, ...points.map((p) => p.y));
    const width = Math.max(from.x + from.width, to.x + to.width, ...points.map((p) => p.x)) - x;
    const height = Math.max(from.y + from.height, to.y + to.height, ...points.map((p) => p.y)) - y;
    void flow.fitBounds({ x, y, width, height }, { ...fitOptions, duration: 180 });
  }

  return <section className="ontology-navigator" aria-label="Ontology graph">
    <div className="ontology-canvas-toolbar">
      <label className="ontology-search"><Search size={16} aria-hidden="true" />
        <input aria-label="Search Ontology" placeholder="Find an entity or relationship" value={query}
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <button type="button" className="draft-button" aria-label="Fit Ontology graph" disabled={!layout || !nodes.length}
        onClick={() => {
          if (layout) void flow.fitBounds({ x: 0, y: 0, width: layout.width, height: layout.height }, { ...fitOptions, duration: 180 });
        }}><ScanSearch size={16} /> Fit graph</button>
    </div>
    <div className="ontology-canvas" ref={viewport}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={measure}
        minZoom={0.06} maxZoom={2} nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null}
        onNodeClick={(_, node) => onSelect({ kind: "entity", id: node.id })}
        onEdgeClick={(_, edge) => onSelect({ kind: "relationship", id: edge.id })}>
        <Background gap={24} color="#384f67" /><Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
      {error ? <div className="ontology-layout-message" role="alert">The graph layout could not load.
        <button className="draft-button" type="button" onClick={() => retry((value) => value + 1)}>Retry</button>
      </div> : !layout && nodes.length > 0 && <span className="ontology-layout-message" role="status">Arranging graph…</span>}
    </div>
    <details className="ontology-index" open={search ? true : undefined}>
      <summary>Entities and relationships <span>{entities.length} entities · {relationships.length} relationships</span></summary>
      <div className="ontology-index-scroll">
        {entities.length > 0 && <ul aria-label="Entities">{entities.map(({ id, name, description }) => <li key={id}>
          <button type="button" aria-pressed={selection?.kind === "entity" && selectedId === id} onClick={() => revealEntity(id)}>
            <strong>{name || "Untitled entity"}</strong>{description && <small>{description}</small>}
          </button>
        </li>)}</ul>}
        {relationships.length > 0 && <ul aria-label="Relationships">{relationships.map(({ id, name, from, to }) => <li key={id}>
          <button type="button" aria-pressed={selection?.kind === "relationship" && selectedId === id}
            onClick={() => revealRelationship(id, from.entityId, to.entityId)}>
            <strong>{name || "Untitled relationship"}</strong><small>{from.label} <ArrowRight size={13} /> {to.label}</small>
          </button>
        </li>)}</ul>}
        {entities.length === 0 && relationships.length === 0 && <p>No matches.</p>}
      </div>
    </details>
  </section>;
}

export function OntologyGraph(props: Parameters<typeof OntologyCanvas>[0]) {
  return <ReactFlowProvider><OntologyCanvas {...props} /></ReactFlowProvider>;
}
