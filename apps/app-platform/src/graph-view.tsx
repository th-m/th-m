import {
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
} from "@xyflow/react";
import type { Node, NodeProps, XYPosition } from "@xyflow/react";
import { useEffect, useMemo } from "react";
import { ChevronDown, PanelRight } from "lucide-react";
import type { Deployment, EnvironmentGraph, Resource } from "./graph-data";
import { activeDeployment, displayName, formatTime, resourceTypes, tenantNames } from "./graph-model";
import { GraphPromotionHistory } from "./promotion-history";
import { hostedDemo } from "./hosted-demo";
import { graphTone, infrastructureAppearance, infrastructureTypeLabel, NodeIcon, useGraphReveal } from "./graph-chrome";
import { DirectedConnections, InspectAction, inspectNode, useNodeInspection } from "./node-inspection";
import type { NodeTarget, OpenNode } from "./node-inspection";

type PlatformNode = Node<{
  category: Resource["kind"];
  title: string;
  typeLabel: string;
  status: Resource["status"];
  statusChangedAt: string | null;
  observation?: Resource["observation"];
}, "platform">;

function Status({ value }: { value: string }) {
  return <span className="status" data-status={value.toLowerCase()}>{displayName(value)}</span>;
}

const cardDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

function StatusTimestamp({ value }: { value?: string | null }) {
  return value ? <time className="status-time" dateTime={value} title={formatTime(value)}>
    {cardDate.format(new Date(value))} UTC
  </time> : <span className="status-time" title="Status change time unavailable">Time unavailable</span>;
}

function GraphCard({ data }: NodeProps<PlatformNode>) {
  const { tone, icon } = infrastructureAppearance(data.category);
  return (
    <div className="graph-card" {...graphTone(tone)}>
      <div className="card-main">
        <NodeIcon tone={tone} icon={icon} />
        <span className="node-copy"><span className="node-type">{data.typeLabel}</span><strong>{data.title}</strong></span>
      </div>
      <div className="card-state"><Status value={data.status} /><StatusTimestamp value={data.statusChangedAt} /></div>
    </div>
  );
}

const nodeTypes = { platform: GraphCard };
const columnGap = 245;
const rowGap = 145;

function gridPosition(index: number, count: number): XYPosition {
  const columns = Math.min(3, Math.ceil(Math.sqrt(count)));
  return { x: (index % columns) * columnGap, y: Math.floor(index / columns) * rowGap };
}

export function buildCanvas(graph: EnvironmentGraph, nodeNames?: Readonly<Record<string, string>>) {
  return graph.resources.map((resource, index): PlatformNode => ({
    id: resource.id,
    type: "platform",
    ariaLabel: `${resourceTypes[resource.kind].label} ${nodeNames?.[resource.id] ?? resource.name}, ${resource.status}`,
    position: gridPosition(index, graph.resources.length),
    data: {
      category: resource.kind,
      title: nodeNames?.[resource.id] ?? resource.name,
      typeLabel: resourceTypes[resource.kind].label,
      status: resource.status,
      statusChangedAt: resource.statusChangedAt,
      observation: resource.observation,
    },
  }));
}

function reconcileCanvas(current: PlatformNode[], next: PlatformNode[]) {
  const previous = new Map(current.map((node) => [node.id, node]));
  const occupied = next.flatMap(({ id }) => {
    const node = previous.get(id);
    return node ? [node.position] : [];
  });
  let slot = 0;
  return next.map((node) => {
    const existing = previous.get(node.id);
    if (existing) return { ...existing, data: node.data, ariaLabel: node.ariaLabel };
    let position = gridPosition(slot++, next.length);
    while (occupied.some(({ x, y }) => Math.abs(x - position.x) < columnGap && Math.abs(y - position.y) < rowGap)) {
      position = gridPosition(slot++, next.length);
    }
    occupied.push(position);
    return { ...node, position };
  });
}

function DeploymentHistory({ graph }: { graph: EnvironmentGraph }) {
  return (
    <section className="inspector-section" aria-label="Deployment history">
      <div className="section-heading"><h3>Deployment history</h3><span>{graph.deployments.length}</span></div>
      {graph.deployments.length === 0 ? <p className="empty-history">No deployments yet.</p> : (
        <ol className="history">
          {graph.deployments.map((deployment, index) => <li key={deployment.id}>
            <details className="deployment-entry">
              <summary aria-label={`Deployment ${deployment.commit.slice(0, 7)}, build ${deployment.status}`}>
                <span className="history-top">
                  <code>{deployment.commit.slice(0, 7)}</code>
                  <span className="deployment-badges">
                    <Status value={deployment.status} />
                    {deployment.id === graph.environment.activeDeploymentId && <Status value="Active" />}
                    {index === 0 && <Status value="Latest" />}
                    <ChevronDown size={14} aria-hidden="true" />
                  </span>
                </span>
                <span className="history-bottom">
                  <span>Recorded <time dateTime={deployment.createdAt}>{formatTime(deployment.createdAt)}</time></span>
                </span>
              </summary>
              <DeploymentDetails row={deployment} />
            </details>
          </li>)}
        </ol>
      )}
    </section>
  );
}

function DeploymentDetails({ row }: { row: Deployment }) {
  return (
    <dl className="facts">
      <div><dt>Commit</dt><dd><code>{row.commit}</code></dd></div>
      <div><dt>Template</dt><dd>{row.template}@{row.templateVersion}</dd></div>
      <div><dt>Build result</dt><dd>{displayName(row.status)}</dd></div>
      {row.statusChangedAt && <div><dt>Build status changed</dt>
        <dd><time dateTime={row.statusChangedAt}>{formatTime(row.statusChangedAt)}</time></dd></div>}
    </dl>
  );
}

function EnvironmentOverview({ graph }: { graph: EnvironmentGraph }) {
  const { tone, icon } = infrastructureAppearance("environment");
  const active = activeDeployment(graph);
  return <div className="inspector-content">
    <div className="inspector-title" {...graphTone(tone)}>
      <NodeIcon tone={tone} icon={icon} />
      <div><p>Environment</p><h3>{displayName(graph.environment.name)}</h3></div>
    </div>
    <dl className="facts">
      <div><dt>Tenant</dt><dd>{tenantNames[graph.tenant] ?? graph.tenant}</dd></div>
      <div><dt>Project</dt><dd>{graph.project.displayName}</dd></div>
      <div><dt>Active deployment</dt><dd>{active ? <code>{active.commit.slice(0, 7)}</code> : "None"}</dd></div>
    </dl>
  </div>;
}

function NodeDetails({ node, graph, target, select, onOpen }: {
  node: PlatformNode;
  graph: EnvironmentGraph;
  target: NodeTarget;
  onOpen: OpenNode;
  select: (id: string) => void;
}) {
  const { data } = node;
  const { tone, icon, category } = infrastructureAppearance(data.category);
  const resourceType = resourceTypes[data.category];
  return (
    <div className="inspector-content">
      <div className="inspector-title" {...graphTone(tone)} aria-live="polite">
        <NodeIcon tone={tone} icon={icon} />
        <div><p>{infrastructureTypeLabel(data.typeLabel, category)}</p><h3>{data.title}</h3></div>
      </div>
      <div className="inspector-status"><Status value={data.status} /><StatusTimestamp value={data.statusChangedAt} /></div>
      <dl className="facts">
        <div><dt>Tenant</dt><dd>{tenantNames[graph.tenant] ?? graph.tenant}</dd></div>
        <div><dt>Project</dt><dd>{graph.project.displayName}</dd></div>
        <div><dt>Environment</dt><dd>{displayName(graph.environment.name)}</dd></div>
        {resourceType.blockPackage && <div><dt>Block package</dt><dd><code>{resourceType.blockPackage}</code></dd></div>}
      </dl>
      {!hostedDemo && <InspectAction node={target} open={onOpen} />}
      <DirectedConnections node={target} select={select} />
    </div>
  );
}

function LiveWorkspace({ graph, onOpen, promotedRevision, nodeNames }: { graph: EnvironmentGraph; onOpen: OpenNode; promotedRevision?: number; nodeNames?: Readonly<Record<string, string>> }) {
  const initialNodes = useMemo(() => buildCanvas(graph, nodeNames), [graph, nodeNames]);
  const [nodes, setNodes, onNodesChange] = useNodesState<PlatformNode>(initialNodes);
  useEffect(() => {
    setNodes((current) => reconcileCanvas(current, initialNodes));
  }, [initialNodes, setNodes]);
  const inspected = nodes.find((node) => node.selected);
  const { viewport, reveal } = useGraphReveal();
  const items = initialNodes.map(({ id, data }) => ({
    id, name: data.title, type: data.typeLabel,
    tone: infrastructureAppearance(data.category).tone,
  }));
  function resolve(id: string) {
    const item = items.find((row) => row.id === id);
    const node = initialNodes.find((row) => row.id === id);
    return item && node
      ? inspectNode(item, node.data.category, items, [], select, node.data.status, node.data.statusChangedAt, node.data.observation)
      : undefined;
  }
  const inspection = useNodeInspection(resolve, hostedDemo ? undefined : onOpen);
  const inspectedTarget = inspected && resolve(inspected.id);
  function select(id: string) {
    setNodes((current) => current.map((node) => !!node.selected === (node.id === id) ? node : { ...node, selected: node.id === id }));
    void reveal(id);
  }
  return (
    <section className="workspace graph-shell live-workspace" aria-label="Environment graph workspace">
      <div className="canvas">
        <div className="viewport" ref={viewport} aria-label="Graph canvas" {...inspection.canvas}>
          <ReactFlow
            {...inspection.flow}
            nodes={nodes}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            nodesConnectable={false}
            edgesFocusable={false}
            edgesReconnectable={false}
            deleteKeyCode={null}
            multiSelectionKeyCode={null}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
            minZoom={0.18}
            maxZoom={2}
          >
            <Controls position="bottom-right" showInteractive={false} />
          </ReactFlow>
          {nodes.length === 0 && <p className="canvas-empty">No resources in this environment.</p>}
          {inspection.preview}
        </div>
      </div>
      <aside className="inspector" aria-label={inspectedTarget ? "Node details" : "Environment details"}>
        <div className="workspace-bar"><PanelRight size={17} aria-hidden="true" /><h2>Details</h2></div>
        <div className="inspector-body">
          {inspected && inspectedTarget
            ? <NodeDetails node={inspected} graph={graph} target={inspectedTarget} select={select} onOpen={onOpen} />
            : <EnvironmentOverview graph={graph} />}
          <DeploymentHistory graph={graph} />
          {!hostedDemo && <GraphPromotionHistory graph={graph} promotedRevision={promotedRevision} />}
        </div>
      </aside>
    </section>
  );
}

export function GraphView(props: { graph: EnvironmentGraph; onOpen: OpenNode; promotedRevision?: number; nodeNames?: Readonly<Record<string, string>> }) {
  return <ReactFlowProvider><LiveWorkspace {...props} /></ReactFlowProvider>;
}
