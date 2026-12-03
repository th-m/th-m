import { Controls, Handle, Position, ReactFlow, useUpdateNodeInternals } from "@xyflow/react";
import type { Edge, Node, NodeProps } from "@xyflow/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { EditorDock } from "../../../editor-dock";
import { appKinds, builtInTypes, generationIssues, ports, rootScope, tanstackKinds, wireIssue } from "./document";
import type { AppGraph, Definition, Field, Kind, Placement, Port, ViewNode, Wire } from "./document";
import { sampleGraph } from "./sample";
import "./view.css";

type ComposerCard = Node<{ label: string; kind: Kind; ports: ReturnType<typeof ports> }, "component">;
const nodeTypes = { component: ComponentCard };
const uid = () => crypto.randomUUID();
const formClass = "draft-field";

function ComponentCard({ id, data }: NodeProps<ComposerCard>) {
  const update = useUpdateNodeInternals();
  const signature = JSON.stringify(data.ports);
  useEffect(() => update(id), [id, signature, update]);
  function row(port: Port, side: "source" | "target") {
    return <div key={port.id} className={`composer-port composer-${side}`}>
      <Handle id={port.id} type={side} position={side === "source" ? Position.Right : Position.Left}
        aria-label={port.label} isConnectable={true} />
      <span>{port.label}</span>
    </div>;
  }
  return <div className="composer-card"><small>{data.kind}</small><strong>{data.label}</strong>
    {data.ports.inputs.map((p) => row(p, "target"))}{data.ports.outputs.map((p) => row(p, "source"))}
  </div>;
}

function FieldControl({ label, children }: { label: string; children: ReactNode }) {
  return <label className={formClass}><span>{label}</span>{children}</label>;
}

export function AppComposer({ graph, update, editable, canExport, name }: {
  graph: AppGraph; update: (next: AppGraph) => void; editable: boolean; canExport: boolean; name: string;
}) {
  const [scope, setScope] = useState(rootScope);
  const [page, setPage] = useState<string>();
  const [openedInstance, setOpenedInstance] = useState<string>();
  const [chosen, setChosen] = useState<string>();
  const [edge, setEdge] = useState<string>();
  const [issue, setIssue] = useState<string>();
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const definition = graph.definitions.find(({ id }) => id === scope);
  const graphNodes = graph.nodes.filter((node) => node.scope === scope);
  const node = graphNodes.find(({ id }) => id === chosen);
  const instance = graph.nodes.find(({ id, kind }) => id === openedInstance && kind === "Feature");
  const pageNode = graph.nodes.find(({ id, kind }) => id === page && kind === "Page");
  const writable = editable && !definition?.published;
  const issues = useMemo(() => generationIssues(graph), [graph]);

  function change(next: AppGraph) { update(next); setIssue(undefined); }
  function chooseScope(id: string) { if (id === rootScope) setOpenedInstance(undefined); setScope(id); setChosen(undefined); setEdge(undefined); setSource(""); setTarget(""); setPage(undefined); }
  function patchNode(id: string, patch: Partial<ViewNode>) {
    change({ ...graph, nodes: graph.nodes.map((item) => item.id === id ? { ...item, ...patch } : item) });
  }
  function updateNode(patch: Partial<ViewNode>) { if (node) patchNode(node.id, patch); }
  function add(kind: Kind, context = scope, ref?: string, label = String(kind)) {
    const item = makeNode(kind, context, graph.nodes.filter((n) => n.scope === context).length, label, ref);
    change({ ...graph, nodes: [...graph.nodes, item] });
    setChosen(item.id);
  }
  function createFeature() {
    const id = uid();
    const item: Definition = { id, feature: uid(), name: "New Feature", revision: 1, published: false };
    const instance = makeNode("Feature", rootScope, graphNodes.length, item.name, id);
    change({ ...graph, definitions: [...graph.definitions, item], nodes: [...graph.nodes, instance] });
    chooseScope(id);
  }
  function revise(original: Definition) {
    const existing = graph.definitions.find((item) => item.feature === original.feature && !item.published);
    if (existing) { chooseScope(existing.id); return; }
    const id = uid();
    const remap = new Map(graph.nodes.filter((item) => item.scope === original.id).map((item) => [item.id, uid()]));
    const revision = Math.max(...graph.definitions.filter((item) => item.feature === original.feature).map((item) => item.revision)) + 1;
    change({
      ...graph,
      definitions: [...graph.definitions, { ...original, id, revision, published: false }],
      nodes: [...graph.nodes, ...graph.nodes.filter((item) => remap.has(item.id)).map((item) => ({ ...item, id: remap.get(item.id)!, scope: id }))],
      wires: [...graph.wires, ...graph.wires.filter((item) => remap.has(item.source) && remap.has(item.target))
        .map((item) => ({ ...item, id: uid(), source: remap.get(item.source)!, target: remap.get(item.target)! }))],
      inputs: [...graph.inputs, ...graph.inputs.filter((item) => item.revision === original.id).map((item) => ({ ...item, revision: id }))],
      types: [...graph.types, ...graph.types.filter((item) => item.revision === original.id).map((item) => ({ ...item, revision: id }))],
    });
    chooseScope(id);
  }
  function open(item: ViewNode) {
    if (item.kind === "Page") { setPage(item.id); return; }
    if (item.kind === "Feature" && item.ref) { setOpenedInstance(item.id); chooseScope(item.ref); }
  }
  function connect(from: string, out: string, to: string, input: string) {
    if (!writable || from === to) return;
    if (graph.wires.some((wire) => wire.source === from && wire.out === out && wire.target === to && wire.in === input)) return;
    const wire: Wire = { id: uid(), source: from, out, target: to, in: input };
    const failure = wireIssue(graph, wire);
    if (failure) { setIssue(failure); return; }
    change({ ...graph, wires: [...graph.wires, wire] });
  }
  function removeNode() {
    if (!node) return;
    change({
      ...graph, nodes: graph.nodes.filter(({ id }) => id !== node.id),
      wires: graph.wires.filter(({ source, target }) => source !== node.id && target !== node.id),
      routes: graph.routes.filter(({ router }) => router !== node.id),
      placements: graph.placements.filter(({ instance, page }) => instance !== node.id && page !== node.id),
    });
    setChosen(undefined);
  }
  function exportGraph() {
    if (!canExport || issues.length) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(graph, null, 2) + "\n"], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "app-graph.json" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const ids = new Set(graphNodes.map(({ id }) => id));
  const nodes: ComposerCard[] = graphNodes.map((item) => ({
    id: item.id, type: "component", position: { x: item.x, y: item.y }, ariaLabel: `${item.kind} ${item.label}`,
    data: { label: item.label, kind: item.kind, ports: ports(graph, item) }, selected: chosen === item.id,
  }));
  const edges: Edge[] = graph.wires.filter((item) => ids.has(item.source) && ids.has(item.target)).map((item) => ({
    id: item.id, source: item.source, target: item.target, sourceHandle: item.out, targetHandle: item.in,
    selected: edge === item.id, style: wireIssue(graph, item) ? { stroke: "#ed98a8" } : undefined,
  }));
  const available = scope === rootScope
    ? appKinds.filter((item) => !["Input", "Feature"].includes(item))
    : (["Network", "Socket", "UI", "Process", "Query", "DB", "AI", "Store"] as const);
  const connectionOutputs = graphNodes.flatMap((item) => ports(graph, item).outputs.map((p) =>
    ({ value: item.id + ":" + p.id, label: item.label + " · " + p.label })));
  const connectionInputs = graphNodes.flatMap((item) => ports(graph, item).inputs.map((p) =>
    ({ value: item.id + ":" + p.id, label: item.label + " · " + p.label })));

  return <section className="composer" aria-label="App composer">
    <div className="composer-toolbar">
      {(definition || pageNode) && <button type="button" className="draft-button" onClick={() => chooseScope(rootScope)}>Back to App graph</button>}
      <h3>{definition ? `${definition.name} · Revision ${definition.revision}` : pageNode ? pageNode.label + " layout" : name + " App graph"}</h3>
      {editable && scope === rootScope && !pageNode && !graph.nodes.length &&
        <button type="button" className="draft-button" onClick={() => change(sampleGraph())}>Load app example</button>}
      {editable && scope === rootScope && !pageNode && <button type="button" className="draft-button" onClick={createFeature}>New Feature</button>}
      {editable && definition?.published && <button type="button" className="draft-button" onClick={() => revise(definition)}>Edit new revision</button>}
      {writable && definition && <button type="button" className="draft-button" onClick={() => change({
        ...graph, definitions: graph.definitions.map((item) => item.id === definition.id ? { ...item, published: true } : item),
      })}>Save Feature revision</button>}
      {scope === rootScope && !pageNode && <button type="button" className="draft-button"
        disabled={!canExport || !graph.routes.length || issues.length > 0} onClick={exportGraph}>Export saved app graph</button>}
    </div>
    {pageNode ? <PageLayout graph={graph} page={pageNode} update={change} editable={editable} /> : <>
      <div className="composer-workspace">
        <div className="composer-canvas" aria-label={definition ? "Feature canvas" : "App canvas"}
          onKeyDown={(event) => { if (event.key !== "Enter" || !(event.target instanceof HTMLElement)) return;
            const id = event.target.closest<HTMLElement>(".react-flow__node")?.dataset.id;
            const selected = graphNodes.find((item) => item.id === id);
            if (selected && (selected.kind === "Page" || selected.kind === "Feature")) { event.preventDefault(); open(selected); } }}>
          <ReactFlow key={scope + (nodes.length ? ":graph" : ":empty")} nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={.15}
            nodesDraggable={writable} nodesConnectable={writable} deleteKeyCode={null}
            onNodeClick={(_event, item) => {
              const selected = graphNodes.find(({ id }) => id === item.id);
              if (selected?.kind === "Feature") { open(selected); return; }
              setChosen(item.id); setEdge(undefined);
            }}
            onNodeDoubleClick={(_event, item) => { const selected = graphNodes.find(({ id }) => id === item.id); if (selected) open(selected); }}
            onEdgeClick={(_event, item) => { setEdge(item.id); setChosen(undefined); }}
            onNodesChange={(changes) => {
              if (!writable) return;
              const moved = new Map(changes.applyTo(nodes).filter((item, index) => {
                const before = nodes[index];
                return before?.id === item.id && (before.position.x !== item.position.x || before.position.y !== item.position.y);
              }).map((item) => [item.id, item.position]));
              if (moved.size) change({ ...graph, nodes: graph.nodes.map((item) => {
                const point = moved.get(item.id);
                return point ? { ...item, x: point.x, y: point.y } : item;
              }) });
            }}
            onConnect={({ source, target, sourceHandle, targetHandle }) => {
              if (sourceHandle && targetHandle) connect(source, sourceHandle, target, targetHandle);
            }}>
            <Controls showInteractive={false} />
          </ReactFlow>
          {writable && <EditorDock groups={[
            { id: "apps", title: "TanStack", actions: available.filter((kind) => tanstackKinds.some((value) => value === kind))
              .map((kind) => ({ id: kind, title: kind, run: () => add(kind) })) },
            { id: "data", title: "Components", actions: available.filter((kind) => !tanstackKinds.some((value) => value === kind))
              .map((kind) => ({ id: kind, title: kind, run: () => add(kind) })) },
          ]} />}
        </div>
        <aside className="composer-details" aria-label="Details">
          <h3>Details</h3>
          {issue && <p role="alert">{issue}</p>}
          {definition && instance && <div className="composer-controls">
            <FieldControl label="Instance name"><input value={instance.label} disabled={!editable} maxLength={100}
              onChange={(event) => patchNode(instance.id, { label: event.target.value })} /></FieldControl>
            <InstanceDetails node={instance} graph={graph} editable={editable}
              updateNode={(patch) => {
                patchNode(instance.id, patch);
                if (patch.ref) chooseScope(patch.ref);
              }}
              duplicate={() => {
                const duplicate = makeNode("Feature", rootScope, graph.nodes.filter((item) => item.scope === rootScope).length,
                  (instance.label + " copy").slice(0, 100), instance.ref);
                change({ ...graph, nodes: [...graph.nodes, duplicate] });
                chooseScope(rootScope);
                setChosen(duplicate.id);
              }} />
            {editable && <button type="button" className="draft-button draft-remove" onClick={() => {
              change({ ...graph, nodes: graph.nodes.filter(({ id }) => id !== instance.id),
                wires: graph.wires.filter(({ source, target }) => source !== instance.id && target !== instance.id),
                placements: graph.placements.filter((item) => item.instance !== instance.id) });
              chooseScope(rootScope);
            }}>Remove instance</button>}
          </div>}
          {node && <>
            <FieldControl label="Node name"><input value={node.label} disabled={!writable} maxLength={100}
              onChange={(event) => updateNode({ label: event.target.value })} /></FieldControl>
            {(node.kind === "Page" || node.kind === "Feature") && <button type="button" className="draft-button"
              onClick={() => open(node)}>{node.kind === "Page" ? "Open Page layout" : "Open Feature graph"}</button>}
            {node.kind === "Router" && <RouterDetails graph={graph} router={node} editable={writable} update={change} />}
            {node.kind === "Feature" && <InstanceDetails node={node} graph={graph} editable={writable} updateNode={updateNode}
              duplicate={() => { if (node.ref) add("Feature", rootScope, node.ref, node.label + " copy"); }} />}
            {["Network", "Socket", "Process", "UI"].includes(node.kind) && <NodeConfiguration node={node} graph={graph}
              editable={writable} update={updateNode} />}
            {writable && node.kind !== "Input" && <button type="button" className="draft-button draft-remove" onClick={removeNode}>Remove node</button>}
          </>}
          {writable && edge && <button type="button" className="draft-button" onClick={() => {
            change({ ...graph, wires: graph.wires.filter(({ id }) => id !== edge) }); setEdge(undefined);
          }}>Remove connection</button>}
          {writable && connectionOutputs.length > 0 && connectionInputs.length > 0 && <div className="composer-controls">
            <h4>Connect ports</h4>
            <PortPicker label="Output" value={source} choices={connectionOutputs} select={setSource} />
            <PortPicker label="Input" value={target} choices={connectionInputs} select={setTarget} />
            <button type="button" className="draft-button" disabled={!source || !target} onClick={() => {
              const [from, out] = source.split(":"); const [to, input] = target.split(":");
              connect(from, out, to, input);
            }}>Connect</button>
          </div>}
        </aside>
      </div>
      {definition && <DefinitionDetails graph={graph} definition={definition} editable={writable} update={change} />}
      {!definition && issues.length > 0 && <details className="composer-issues"><summary>Generation checks ({issues.length})</summary>
        <ul>{issues.map((item, index) => <li key={index}>{item}</li>)}</ul></details>}
    </>}
  </section>;
}

function makeNode(kind: Kind, scope: string, index: number, label = String(kind), ref?: string): ViewNode {
  return { id: uid(), scope, kind, label, x: (index % 3) * 235, y: Math.floor(index / 3) * 155, ...(ref && { ref }) };
}
function PortPicker({ label, value, choices, select }: {
  label: string; value: string; choices: { label: string; value: string }[]; select: (value: string) => void;
}) {
  return <FieldControl label={label}><select value={value} onChange={(event) => select(event.target.value)}>
    <option value="">Select a port</option>{choices.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
  </select></FieldControl>;
}

function RouterDetails({ graph, router, editable, update }: {
  graph: AppGraph; router: ViewNode; editable: boolean; update: (value: AppGraph) => void;
}) {
  return <div className="composer-controls"><h4>Route paths</h4>
    {graph.routes.filter((item) => item.router === router.id).map((item) => <div key={item.id} className="composer-form-row">
      <FieldControl label="Path"><input value={item.path} disabled={!editable} maxLength={180}
        onChange={(event) => update({ ...graph, routes: graph.routes.map((entry) => entry.id === item.id
          ? { ...entry, path: event.target.value } : entry) })} /></FieldControl>
      {editable && <button type="button" className="draft-button" onClick={() => update({ ...graph,
        routes: graph.routes.filter(({ id }) => id !== item.id), wires: graph.wires.filter(({ out }) => out !== item.id),
      })}>Remove route</button>}
    </div>)}
    {editable && <button type="button" className="draft-button" onClick={() =>
      update({ ...graph, routes: [...graph.routes, { id: uid(), router: router.id, path: "" }] })}>Add route</button>}
  </div>;
}

function InstanceDetails({ node, graph, editable, updateNode, duplicate }: {
  node: ViewNode; graph: AppGraph; editable: boolean; updateNode: (patch: Partial<ViewNode>) => void; duplicate: () => void;
}) {
  const current = graph.definitions.find(({ id }) => id === node.ref);
  const versions = graph.definitions.filter((item) => item.feature === current?.feature && item.published && item.id !== node.ref);
  const [revision, setRevision] = useState("");
  return <div className="composer-controls">
    <p>{current?.name} · Revision {current?.revision}{current?.published ? "" : " draft"}</p>
    {editable && <button type="button" className="draft-button" onClick={duplicate}>Duplicate instance</button>}
    {editable && versions.length > 0 && <>
      <PortPicker label="Available Feature revision" value={revision} choices={versions.map((item) => ({
        label: "Revision " + item.revision, value: item.id,
      }))} select={setRevision} />
      <button type="button" className="draft-button" disabled={!versions.some(({ id }) => id === revision)}
        onClick={() => updateNode({ ref: revision })}>Adopt revision</button>
    </>}
  </div>;
}

function TypeSelect({ graph, scope, value, change, editable, label = "Data type" }: {
  graph: AppGraph; scope: string; value: string; change: (value: string) => void; editable: boolean; label?: string;
}) {
  return <FieldControl label={label}><select value={value} disabled={!editable} onChange={(event) => change(event.target.value)}>
    {Object.keys(builtInTypes).map((kind) => <option key={kind}>{kind}</option>)}
    {graph.types.filter(({ revision }) => revision === scope).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
  </select></FieldControl>;
}

function NodeConfiguration({ node, graph, editable, update }: {
  node: ViewNode; graph: AppGraph; editable: boolean; update: (patch: Partial<ViewNode>) => void;
}) {
  return <div className="composer-controls">
    {(node.kind === "Network" || node.kind === "Socket") && <FieldControl label={node.kind === "Socket" ? "WebSocket endpoint" : "HTTP endpoint"}>
      <input value={node.setting ?? ""} disabled={!editable} maxLength={260}
        placeholder={node.kind === "Socket" ? "/api/todo-updates" : "/api/todos"}
        onChange={(event) => update({ setting: event.target.value })} />
    </FieldControl>}
    {node.kind === "UI" && <FieldControl label="Component"><select value={node.setting ?? "Todo list"}
      disabled={!editable} onChange={(event) => update({ setting: event.target.value })}>
      <option>Todo list</option><option>CloudFormation IDE</option><option>Text</option>
    </select></FieldControl>}
    <TypeSelect graph={graph} scope={node.scope} value={node.dataType ?? "todo-list"} editable={editable}
      change={(dataType) => update({ dataType })} />
  </div>;
}

function DefinitionDetails({ graph, definition, update, editable }: {
  graph: AppGraph; definition: Definition; update: (graph: AppGraph) => void; editable: boolean;
}) {
  const inputs = graph.inputs.filter(({ revision }) => revision === definition.id);
  const types = graph.types.filter(({ revision }) => revision === definition.id);
  return <div className="feature-contract composer-controls">
    <FieldControl label="Feature name"><input value={definition.name} maxLength={100} disabled={!editable}
      onChange={(event) => update({ ...graph, definitions: graph.definitions.map((item) =>
        item.id === definition.id ? { ...item, name: event.target.value } : item) })} /></FieldControl>
    <h4>Feature inputs</h4>
    {inputs.map((input) => {
      const change = (patch: Partial<typeof input>) => update({ ...graph, inputs: graph.inputs.map((item) =>
        item.id === input.id && item.revision === definition.id ? { ...item, ...patch } : item) });
      return <div className="composer-form-row" key={input.id}>
        <FieldControl label="Input name"><input value={input.label} disabled={!editable} maxLength={100}
          onChange={(event) => change({ label: event.target.value })} /></FieldControl>
        <TypeSelect graph={graph} scope={definition.id} value={input.type} editable={editable}
          change={(type) => change({ type })} label="Input type" />
        <label><input type="checkbox" checked={input.required} disabled={!editable}
          onChange={(event) => change({ required: event.target.checked })} /> Required</label>
      </div>;
    })}
    {editable && <button type="button" className="draft-button" onClick={() => {
      const id = uid();
      update({ ...graph, inputs: [...graph.inputs, { id, revision: definition.id, label: "Input", type: "text", required: false }],
        nodes: [...graph.nodes, makeNode("Input", definition.id, inputs.length, "Feature input", id)] });
    }}>Add input</button>}
    <h4>Feature-local types</h4>
    {types.map((type) => {
      const change = (patch: Partial<typeof type>) => update({ ...graph, types: graph.types.map((item) =>
        item.id === type.id && item.revision === definition.id ? { ...item, ...patch } : item) });
      const field = (index: number, patch: Partial<Field>) => change({ fields: type.fields.map((item, i) => index === i ? { ...item, ...patch } : item) });
      return <div className="composer-type" key={type.id}>
        <div className="composer-form-row">
          <FieldControl label="Type name"><input value={type.label} disabled={!editable} maxLength={100}
            onChange={(event) => change({ label: event.target.value })} /></FieldControl>
          <label><input type="checkbox" checked={type.list} disabled={!editable}
            onChange={(event) => change({ list: event.target.checked })} /> List of records</label>
        </div>
        {type.fields.map((item, index) => <div className="composer-form-row" key={index}>
          <FieldControl label="Field name"><input value={item.name} disabled={!editable} maxLength={63}
            onChange={(event) => field(index, { name: event.target.value })} /></FieldControl>
          <FieldControl label="Field type"><select value={item.type} disabled={!editable}
            onChange={(event) => field(index, { type: event.target.value as Field["type"] })}>
            <option>text</option><option>number</option><option>boolean</option></select></FieldControl>
          <label><input type="checkbox" checked={item.required} disabled={!editable}
            onChange={(event) => field(index, { required: event.target.checked })} /> Required</label>
          {editable && <button type="button" className="draft-button" onClick={() =>
            change({ fields: type.fields.filter((_, i) => i !== index) })}>Remove field</button>}
        </div>)}
        {editable && <button type="button" className="draft-button" onClick={() => change({
          fields: [...type.fields, { name: `field-${uid().slice(0, 8)}`, type: "text", required: true }],
        })}>Add field</button>}
      </div>;
    })}
    {editable && <button type="button" className="draft-button" onClick={() => update({
      ...graph, types: [...graph.types, { id: uid(), revision: definition.id, label: "Local record", list: false, fields: [] }],
    })}>Add local type</button>}
  </div>;
}

const transferType = "application/x-ogentic-feature";
function PageLayout({ graph, page, update, editable }: {
  graph: AppGraph; page: ViewNode; update: (graph: AppGraph) => void; editable: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const latest = graph.definitions.filter((item) => item.published && !graph.definitions.some((other) =>
    other.feature === item.feature && other.published && other.revision > item.revision));
  const instances = graph.nodes.filter(({ kind }) => kind === "Feature");
  const placements = graph.placements.filter((item) => item.page === page.id);
  function place(kind: "definition" | "instance", id: string, column = 1, row = Math.min(100, Math.max(0, ...placements.map((p) => p.row)) + 1)) {
    if (!editable) return;
    const definition = kind === "definition" && latest.find((item) => item.id === id);
    if (kind === "definition" && !definition || kind === "instance" && !instances.some((item) => item.id === id)) return;
    const node = definition ? makeNode("Feature", rootScope, instances.length, definition.name, definition.id) : undefined;
    const instance = node?.id ?? id;
    const previous = placements.find((item) => item.instance === instance);
    const width = Math.min(previous?.width ?? 6, 13 - column);
    const next: Placement = { page: page.id, instance, column, row, width };
    update({ ...graph, nodes: node ? [...graph.nodes, node] : graph.nodes,
      placements: [...graph.placements.filter((item) => item.page !== page.id || item.instance !== instance), next] });
  }
  function drop(event: DragEvent) {
    if (!editable || !area.current) return;
    const [kind, id] = event.dataTransfer.getData(transferType).split(":");
    if (!(kind === "definition" || kind === "instance") || !id) return;
    event.preventDefault();
    const bounds = area.current.getBoundingClientRect();
    const column = Math.min(12, Math.max(1, Math.floor((event.clientX - bounds.left) / (bounds.width / 12)) + 1));
    const row = Math.min(100, Math.max(1, Math.floor((event.clientY - bounds.top) / 65) + 1));
    place(kind, id, column, row);
  }
  function bank(kind: "definition" | "instance", id: string, label: string) {
    return <button type="button" className="draft-button" key={id} disabled={!editable} draggable={editable}
      onClick={() => place(kind, id)} onDragStart={(event) => event.dataTransfer.setData(transferType, kind + ":" + id)}>{label}</button>;
  }
  return <div className="composer-workspace">
    <div className="composer-page-grid" ref={area} aria-label="Page layout canvas" onDrop={drop}
      onDragOver={(event) => { if (editable && event.dataTransfer.types.includes(transferType)) event.preventDefault(); }}>
      {placements.map((item) => <div className="composer-placement" key={item.instance}
        style={{ gridColumn: `${item.column} / span ${item.width}`, gridRow: item.row }}
        draggable={editable} onDragStart={(event) => event.dataTransfer.setData(transferType, "instance:" + item.instance)}>
        <strong>{instances.find(({ id }) => id === item.instance)?.label}</strong>
        {editable && <div className="composer-form-row">
          <button type="button" className="draft-button" aria-label="Move up" disabled={item.row === 1}
            onClick={() => place("instance", item.instance, item.column, item.row - 1)}>↑</button>
          <button type="button" className="draft-button" aria-label="Move down" disabled={item.row === 100}
            onClick={() => place("instance", item.instance, item.column, item.row + 1)}>↓</button>
          <button type="button" className="draft-button" aria-label="Move left" disabled={item.column === 1}
            onClick={() => place("instance", item.instance, item.column - 1, item.row)}>←</button>
          <button type="button" className="draft-button" aria-label="Move right" disabled={item.column === 12}
            onClick={() => place("instance", item.instance, item.column + 1, item.row)}>→</button>
          <button type="button" className="draft-button" onClick={() => update({ ...graph,
            placements: graph.placements.filter((p) => p.page !== item.page || p.instance !== item.instance),
          })}>Remove placement</button>
        </div>}
      </div>)}
    </div>
    <aside className="composer-details" aria-label="Feature Bank"><h3>Feature Bank</h3>
      <h4>Definitions</h4>{latest.map(({ id, name }) => bank("definition", id, name))}
      <h4>Existing instances</h4>{instances.map(({ id, label }) => bank("instance", id, label))}
    </aside>
  </div>;
}
