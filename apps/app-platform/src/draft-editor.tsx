import {
  addEdge,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import type { Connection, Edge, XYPosition } from "@xyflow/react";
import { PanelRight, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
import { blockCategories, draftBlocks, draftTypeLabel, fileBucketDraftType, findDraftBlock, uiDraftType } from "./draft-catalog";
import {
  isDraftRevision, maxDraftCoordinate, maxDraftEdges, maxDraftLabelLength, maxDraftNodes, parseDraft, withoutDraftContextNodes,
} from "./draft-data";
import type { DraftDocument, SavedDraft } from "./draft-data";
import { designConnectionItems, designEdgeOptions, designNodeTypes, labelDesignEdges, toDesignNode } from "./design-canvas";
import type { DesignNode } from "./design-canvas";
import type { EnvironmentGraph } from "./graph-data";
import { buildCanvas } from "./graph-view";
import { accentedEdges, graphTone, infrastructureAppearance, infrastructureTypeLabel, NodeIcon, useGraphReveal } from "./graph-chrome";
import { EditorDock } from "./editor-dock";
import { editorKind } from "./node-editors/contract";
import { DirectedConnections, InspectAction, inspectNode, useNodeInspection } from "./node-inspection";
import type { NodeTarget, OpenNode } from "./node-inspection";
import type { ReactNode } from "react";
import { promotionEndpoint } from "./promotion-data";
import { PromotionDialog } from "./promotion-dialog";
import { hostedDemo, loadHostedDraft, saveHostedDraft } from "./hosted-demo";

export type DraftActivity = { dirty: boolean; saving: boolean };

const blockTransferType = "application/x-app-platform-block";
const paletteGroups = [...new Set(draftBlocks.map((block) => block.category))];

function fromLive(graph: EnvironmentGraph): DraftDocument {
  return {
    nodes: buildCanvas(graph).map(({ id, position, data }) => ({
      id, x: position.x, y: position.y, label: data.title,
      type: data.category === "object_bucket" ? fileBucketDraftType : data.category,
    })),
    edges: [],
  };
}

function draftEndpoint(graph: EnvironmentGraph) {
  return `/api/graph-draft?${new URLSearchParams({
    tenant: graph.tenant, project: graph.project.id, environment: graph.environment.name,
  })}`;
}

function DraftDetails({ node, edge, nodes, edges, onRename, onConnect, onRemove, onSelect, targetNode, onOpen, nameInEditor, openDisabled, locked }: {
  node?: DesignNode;
  edge?: Edge;
  nodes: DesignNode[];
  edges: Edge[];
  onRename: (id: string, label: string) => void;
  onConnect: (source: string, target: string) => void;
  onRemove: () => void;
  onSelect: (id: string) => void;
  targetNode?: NodeTarget;
  nameInEditor: boolean;
  openDisabled: boolean;
  locked: boolean;
  onOpen: OpenNode;
}) {
  const [target, setTarget] = useState("");
  const { tone, icon, category } = infrastructureAppearance(node?.data.blockType ?? "");
  const selectedName = (id: string) => nodes.find((item) => item.id === id)?.data.label ?? "";
  const targets = node && edges.length < maxDraftEdges ? nodes.filter((item) =>
    item.id !== node.id && !edges.some((link) => link.source === node.id && link.target === item.id)) : [];
  const validTarget = targets.some((item) => item.id === target) ? target : "";
  return (
    <aside className="inspector draft-inspector" aria-label="Draft details">
      <div className="workspace-bar"><PanelRight size={17} aria-hidden="true" /><h2>Details</h2></div>
      <div className="inspector-body"><div className="inspector-content">
        {node ? <>
          <div className="inspector-title" {...graphTone(tone)}>
            <NodeIcon tone={tone} icon={icon} />
            <div><p>{infrastructureTypeLabel(draftTypeLabel(node.data.blockType), category)}</p><h3>{node.data.label || "Untitled node"}</h3></div>
          </div>
          {!nameInEditor && <label className="draft-field">
            <span>Display name</span>
            <input value={node.data.label} onChange={(event) => onRename(node.id, event.target.value)}
              maxLength={maxDraftLabelLength} disabled={locked} required />
          </label>}
          {targetNode && <>{!hostedDemo && <InspectAction node={targetNode} open={onOpen} saveBeforeEdit={!nameInEditor} disabled={openDisabled} />}
            <DirectedConnections node={targetNode} select={locked ? undefined : onSelect} /></>}
          {targets.length > 0 && (
            <div className="connect-form">
              <label className="draft-field">
                <span>Connect to</span>
                <select value={validTarget} disabled={locked} onChange={(event) => setTarget(event.target.value)}>
                  <option value="">Choose a node</option>
                  {targets.map((item) => <option key={item.id} value={item.id}>{item.data.label}</option>)}
                </select>
              </label>
              <button className="draft-button" type="button" disabled={locked || !validTarget}
                onClick={() => { onConnect(node.id, validTarget); setTarget(""); }}>Connect</button>
            </div>
          )}
          <button className="draft-button draft-remove" type="button" disabled={locked} onClick={onRemove}>
            <Trash2 size={15} aria-hidden="true" /> Remove node
          </button>
        </> : edge ? <>
          <div className="inspector-title"><div><p>Design link</p><h3>Connection</h3></div></div>
          <dl className="facts">
            <div><dt>From</dt><dd>{selectedName(edge.source)}</dd></div>
            <div><dt>To</dt><dd>{selectedName(edge.target)}</dd></div>
          </dl>
          <button className="draft-button draft-remove" type="button" disabled={locked} onClick={onRemove}>
            <Trash2 size={15} aria-hidden="true" /> Remove connection
          </button>
        </> : <p className="draft-inspector-empty">Select a node or connection to see its details.</p>}
      </div></div>
    </aside>
  );
}

function DraftEditor({ graph, initial, endpoint, onActivity, onReload, onPromoted, onOpen, erdPreview, nodeNames }: {
  graph: EnvironmentGraph;
  initial: { document: DraftDocument; revision: number | null };
  endpoint: string;
  onActivity: (activity: DraftActivity) => void;
  onReload: () => void;
  onPromoted: (revision: number) => void;
  onOpen: OpenNode;
  erdPreview?: ReactNode;
  nodeNames?: Readonly<Record<string, string>>;
}) {
  const [nodes, setNodes, onNodesChange] = useNodesState<DesignNode>(initial.document.nodes.map(toDesignNode));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.document.edges);
  const [saved, setSaved] = useState(initial);
  const [pending, setPending] = useState<"save" | "save-edit" | "promote">();
  const activeSave = useRef<{ controller: AbortController; openingEditor: boolean } | undefined>(undefined);
  const savedNodeIds = useMemo(() => new Set(saved.document.nodes.map(({ id }) => id)), [saved.document]);
  const locked = pending === "save-edit";
  const [confirmingRevision, setConfirmingRevision] = useState<number>();
  const [issue, setIssue] = useState<{ text: string; conflict: boolean }>();
  const { viewport, reveal } = useGraphReveal();
  const flow = useReactFlow<DesignNode, Edge>();
  const shownNodes = useMemo(() => nodes.map((item) => {
    const label = nodeNames?.[item.id];
    return !label || label === item.data.label ? item
      : { ...item, ariaLabel: `${draftTypeLabel(item.data.blockType)} ${label}`, data: { ...item.data, label } };
  }), [nodes, nodeNames]);
  const node = shownNodes.find((item) => item.selected);
  const edge = edges.find((item) => item.selected);
  const items = useMemo(() => designConnectionItems(shownNodes), [shownNodes]);
  const resolve = (id: string) => {
    const design = nodes.find((item) => item.id === id);
    const item = items.find((row) => row.id === id);
    if (!item || !design) return;
    const expectedKind = design.data.blockType === fileBucketDraftType ? "object_bucket" : design.data.blockType;
    const current = graph.resources.find((resource) => resource.id === id && resource.kind === expectedKind);
    return inspectNode(item, design.data.blockType, items, edges, selectNode, current?.status, current?.statusChangedAt, current?.observation);
  };
  const inspection = useNodeInspection(resolve, hostedDemo ? undefined : openDraftNode, erdPreview);
  const labels = useMemo(() => new Map(shownNodes.map((item) => [item.id, item.data.label])), [shownNodes]);
  const tones = useMemo(() => new Map(nodes.map(({ id, data }) => [id, infrastructureAppearance(data.blockType).tone])), [nodes]);
  const labeledEdges = useMemo(() => accentedEdges(labelDesignEdges(edges, labels), node?.id, tones), [edges, labels, node?.id, tones]);

  const document: DraftDocument = useMemo(() => ({
    nodes: nodes.map(({ id, position, data }) => ({
      id, type: data.blockType, label: data.label, x: position.x, y: position.y,
    })),
    edges: edges.map(({ id, source, target }) => ({ id, source, target })),
  }), [nodes, edges]);
  const validated = useMemo(() => parseDraft(document), [document]);
  const savedJson = useMemo(() => JSON.stringify(parseDraft(saved.document) ?? saved.document), [saved.document]);
  const dirty = JSON.stringify(validated ?? document) !== savedJson;
  const valid = validated !== null;
  const canPromote = valid && !dirty && saved.revision !== null && !issue?.conflict && !pending;

  useEffect(() => { onActivity({ dirty, saving: !!pending }); }, [onActivity, dirty, pending]);
  useEffect(() => () => activeSave.current?.controller.abort(), []);

  function openDraftNode(target: NodeTarget, edit?: boolean, focus?: HTMLElement) {
    if (activeSave.current || pending) return;
    if (savedNodeIds.has(target.id) || !editorKind(target.blockType)) {
      onOpen(target, target.blockType === uiDraftType || edit, focus);
      return;
    }
    if (issue?.conflict) return;
    if (!validated) {
      setIssue({ text: "Check the draft’s node names, layout, and connections before editing this node.", conflict: false });
      return;
    }
    void save({ target, focus });
  }

  function selectNode(id: string) {
    setNodes((current) => current.map((item) => !!item.selected === (item.id === id) ? item : { ...item, selected: item.id === id }));
    setEdges((current) => current.map((item) => item.selected ? { ...item, selected: false } : item));
    void reveal(id);
  }

  function addBlock(type: string, position?: XYPosition) {
    if (activeSave.current?.openingEditor) return;
    const block = findDraftBlock(type);
    const bounds = viewport.current?.getBoundingClientRect();
    if (!block || !bounds || nodes.length >= maxDraftNodes) return;
    const point = position ?? flow.screenToFlowPosition({
      x: bounds.left + bounds.width * .6, y: bounds.top + bounds.height * .55,
    });
    const newNode = toDesignNode({ id: crypto.randomUUID(), type, label: block.name, x: point.x, y: point.y });
    setNodes((current) => [...current.map((item) => ({ ...item, selected: false })), { ...newNode, selected: true }]);
    setEdges((current) => current.map((item) => ({ ...item, selected: false })));
  }

  function dropBlock(event: DragEvent) {
    const type = event.dataTransfer.getData(blockTransferType);
    if (!type) return;
    event.preventDefault();
    addBlock(type, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  }

  function connect(source: string, target: string) {
    if (activeSave.current?.openingEditor || source === target || !labels.has(source) || !labels.has(target)) return;
    setEdges((current) => current.length >= maxDraftEdges ? current : addEdge({
      id: crypto.randomUUID(), source, target,
    }, current));
  }

  function remove() {
    if (activeSave.current?.openingEditor) return;
    if (node) {
      setNodes((current) => current.filter((item) => item.id !== node.id));
      setEdges((current) => current.filter((item) => item.source !== node.id && item.target !== node.id));
    } else if (edge) {
      setEdges((current) => current.filter((item) => item.id !== edge.id));
    }
  }

  async function save(open?: { target: NodeTarget; focus?: HTMLElement }) {
    if (activeSave.current || pending || !validated || issue?.conflict || (!dirty && saved.revision !== null)) return;
    const controller = new AbortController();
    activeSave.current = { controller, openingEditor: !!open };
    setPending(open ? "save-edit" : "save");
    setIssue(undefined);
    try {
      const saveRequest = { expectedRevision: saved.revision, document: validated };
      const response = hostedDemo ? saveHostedDraft(endpoint, saveRequest) : await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saveRequest),
        signal: controller.signal,
      });
      if (!response.ok) {
        const failure: { error?: unknown } | null = await response.json().catch(() => null);
        if (!controller.signal.aborted) setIssue({
          text: typeof failure?.error === "string" ? failure.error : response.status === 409
            ? "The saved draft changed. Reload it before saving again." : "Save could not finish. Your edits are still here.",
          conflict: response.status === 409,
        });
        return;
      }
      const result: SavedDraft = await response.json();
      if (controller.signal.aborted) return;
      const persisted = parseDraft(result.document);
      if (!isDraftRevision(result.revision) || !persisted) throw new Error("Draft save response is invalid.");
      setSaved({ revision: result.revision, document: persisted });
      if (open && persisted.nodes.some(({ id, type }) => id === open.target.id && type === open.target.blockType)) {
        onOpen(open.target, true, open.focus);
      } else if (open) {
        setIssue({ text: "The node was not included in the saved draft.", conflict: false });
      }
    } catch {
      if (!controller.signal.aborted) setIssue({ text: "Save could not finish. Your edits are still here.", conflict: false });
    } finally {
      if (activeSave.current?.controller === controller) activeSave.current = undefined;
      if (!controller.signal.aborted) setPending(undefined);
    }
  }

  async function promote(revision: number) {
    if (activeSave.current || !canPromote || revision !== saved.revision) return;
    setPending("promote");
    setIssue(undefined);
    try {
      const response = await fetch(promotionEndpoint(graph), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: revision }),
      });
      if (response.ok) {
        onPromoted(revision);
      } else {
        const result: { error?: string } = await response.json();
        setIssue({ text: result.error ?? "Promotion could not finish. Try again.", conflict: response.status === 409 });
      }
    } catch {
      setIssue({ text: "Promotion could not finish. Try again.", conflict: false });
    } finally {
      setPending(undefined);
      setConfirmingRevision(undefined);
    }
  }

  const status = pending === "save" || pending === "save-edit" ? "Saving…" : !valid ? "Check node names and layout"
    : dirty ? "Unsaved edits" : saved.revision === null ? "No saved draft yet" : `Saved revision ${saved.revision}`;
  return (
    <section className="workspace graph-shell draft-workspace" aria-label="Draft editor">
        <div className="workspace-bar draft-toolbar">
          <span className="draft-status" role="status">{status}{hostedDemo && " · Drafts stay in this browser tab"}</span>
          <div className="draft-actions">
            <button className="draft-button draft-primary" type="button" onClick={() => void save()}
              disabled={!!pending || !valid || (!dirty && saved.revision !== null) || issue?.conflict}>
              <Save size={15} aria-hidden="true" /> Save draft
            </button>
            {!hostedDemo && <button className="draft-button" type="button" disabled={!canPromote}
              onClick={() => setConfirmingRevision(saved.revision ?? undefined)}>Promote draft</button>}
          </div>
        </div>
      <div className="canvas">
        {issue && <div className="draft-alert" role="alert">
          <span>{issue.text}</span>
          {issue.conflict && <button className="draft-button" type="button"
            onClick={() => { if (!dirty || window.confirm("Discard unsaved edits and reload the saved draft?")) onReload(); }}>
            Reload saved draft
          </button>}
        </div>}
        <div className="viewport" ref={viewport} aria-label="Draft canvas" {...inspection.canvas} onDrop={dropBlock}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(blockTransferType)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }}>
          <ReactFlow {...inspection.flow} onNodeClick={(event, item) => {
            if (hostedDemo || item.data.blockType !== uiDraftType) return;
            const target = resolve(item.id);
            if (target) openDraftNode(target, true, event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined);
          }} nodes={shownNodes} edges={labeledEdges} nodeTypes={designNodeTypes} onNodesChange={locked ? undefined : onNodesChange}
            onEdgesChange={locked ? undefined : onEdgesChange} defaultEdgeOptions={designEdgeOptions}
            onConnect={({ source, target }: Connection) => connect(source, target)}
            isValidConnection={({ source, target }) => source !== target}
            nodesDraggable={!locked} nodesConnectable={!locked} elementsSelectable={!locked}
            deleteKeyCode={locked ? null : undefined} edgesReconnectable={false} elevateEdgesOnSelect={false} multiSelectionKeyCode={null}
            nodeExtent={[[-maxDraftCoordinate, -maxDraftCoordinate], [maxDraftCoordinate, maxDraftCoordinate]]}
            fitView fitViewOptions={{ padding: .15, maxZoom: 1 }} minZoom={.18} maxZoom={2}>
            <Controls position="bottom-right" showInteractive={false} />
          </ReactFlow>
          {nodes.length === 0 && <p className="draft-canvas-empty">Add a block from Edit tools to start the draft.</p>}
          {inspection.preview}
          <EditorDock groups={paletteGroups.map((category) => ({
            id: category, title: blockCategories[category].label,
            actions: draftBlocks.filter((block) => block.category === category).map((block) => ({
              id: block.id, title: block.name, disabled: locked || nodes.length >= maxDraftNodes, run: () => addBlock(block.id),
              drag: (event) => {
                event.dataTransfer.setData(blockTransferType, block.id);
                event.dataTransfer.effectAllowed = "copy";
              },
            })),
          }))} />
        </div>
      </div>
      <DraftDetails key={node?.id ?? edge?.id} node={node} edge={edge} nodes={shownNodes} edges={edges}
        nameInEditor={!hostedDemo && !!node && savedNodeIds.has(node.id)}
        locked={locked} openDisabled={!!pending || (!!node && !savedNodeIds.has(node.id) && (!valid || !!issue?.conflict))}
        onRename={(id, label) => setNodes((current) => current.map((item) => item.id === id
          ? { ...item, ariaLabel: `${draftTypeLabel(item.data.blockType)} ${label}`, data: { ...item.data, label } }
          : item))}
        onConnect={connect} onRemove={remove} onSelect={selectNode} targetNode={node && resolve(node.id)} onOpen={openDraftNode} />
      {confirmingRevision !== undefined && <PromotionDialog graph={graph} revision={confirmingRevision}
        promoting={pending === "promote"} onCancel={() => setConfirmingRevision(undefined)}
        onConfirm={() => void promote(confirmingRevision)} />}
    </section>
  );
}

type DraftLoad =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; initial: { document: DraftDocument; revision: number | null } };

export function DraftView({ graph, onActivity, onPromoted, onOpen, erdPreview, nodeNames }: {
  graph: EnvironmentGraph;
  onActivity: (activity: DraftActivity) => void;
  onPromoted: (revision: number) => void;
  onOpen: OpenNode;
  erdPreview?: ReactNode;
  nodeNames?: Readonly<Record<string, string>>;
}) {
  const endpoint = draftEndpoint(graph);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<DraftLoad>({ status: "loading" });
  const initialGraph = useMemo(() => fromLive(graph), [graph]);

  useEffect(() => {
    const controller = new AbortController();
    async function getDraft() {
      try {
        const response = hostedDemo ? Response.json(loadHostedDraft(endpoint)) : await fetch(endpoint, { signal: controller.signal });
        if (!response.ok) {
          const failure: { error?: string } = await response.json();
          throw new Error(failure.error ?? "Could not open the draft.");
        }
        const draft: SavedDraft | null = await response.json();
        const initial = draft ? { ...draft, document: withoutDraftContextNodes(draft.document) }
          : { document: initialGraph, revision: null };
        if (!controller.signal.aborted) setLoad({ status: "ready", initial });
      } catch (failure) {
        if (!controller.signal.aborted) setLoad({
          status: "error",
          message: failure instanceof Error ? failure.message : "Could not open the draft.",
        });
      }
    }
    void getDraft();
    return () => controller.abort();
  }, [endpoint, attempt, initialGraph]);

  function reload() {
    onActivity({ dirty: false, saving: false });
    setLoad({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  if (load.status !== "ready") return (
    load.status === "loading" ? <section className="message" role="status">Loading design draft…</section> :
      <section className="message">
        <div role="alert"><h2>Could not open the draft</h2><p>{load.message}</p></div>
        <button type="button" onClick={reload}>Try again</button>
      </section>
  );
  return (
    <ReactFlowProvider>
      <DraftEditor graph={graph} initial={load.initial} endpoint={endpoint} onActivity={onActivity}
        onReload={reload} onPromoted={onPromoted} onOpen={onOpen} erdPreview={erdPreview} nodeNames={nodeNames} />
    </ReactFlowProvider>
  );
}
