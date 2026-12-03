import type { Edge } from "@xyflow/react";
import { useState } from "react";
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from "react";
import { useMotionValue } from "motion/react";
import { HoverImageLinks } from "./aceternity/hover-image-links";
import { HoverBorderGradient } from "./aceternity/hover-border-gradient";
import { editorKind } from "./node-editors/contract";
import { databaseDraftType } from "./draft-catalog";
import type { ResourceObservation } from "./graph-data";
import { displayName, formatTime } from "./graph-model";
import { GraphConnections, graphTone, infrastructureAppearance, NodeIcon, nodeConnections } from "./graph-chrome";
import type { ConnectedItem, ConnectionRow } from "./graph-chrome";

export type NodeTarget = ConnectedItem & {
  blockType: string;
  status?: string;
  statusChangedAt?: string | null;
  observation?: ResourceObservation;
  inputs: ConnectionRow[];
  outputs: ConnectionRow[];
  reveal?: (id: string) => void;
};
export type OpenNode = (target: NodeTarget, edit?: boolean, focus?: HTMLElement) => void;

export function inspectNode(item: ConnectedItem, type: string, items: ConnectedItem[], edges: Edge[],
  reveal: (id: string) => void, status?: string, statusChangedAt?: string | null, observation?: ResourceObservation): NodeTarget {
  return { ...item, blockType: type, reveal, status, statusChangedAt, observation,
    inputs: nodeConnections(item.id, items, edges.filter((e) => e.target === item.id)),
    outputs: nodeConnections(item.id, items, edges.filter((e) => e.source === item.id)) };
}

export function DirectedConnections({ node, select }: { node: NodeTarget; select?: (id: string) => void }) {
  return <>
    <GraphConnections title="Inputs" rows={node.inputs} select={select} />
    <GraphConnections title="Outputs" rows={node.outputs} select={select} />
  </>;
}

export function NodeReadDetails({ node, select }: { node: NodeTarget; select?: (id: string) => void }) {
  const { tone, icon } = infrastructureAppearance(node.blockType);
  return <div className="inspector-content">
    <div className="inspector-title" {...graphTone(tone)}>
      <NodeIcon tone={tone} icon={icon} /><div><p>{node.type}</p><h3>{node.name}</h3></div>
    </div>
    <dl className="facts">
      {node.status && <>
        <div><dt>Recorded status</dt><dd>{displayName(node.status)}</dd></div>
        <div><dt>Status changed</dt><dd>{node.statusChangedAt
          ? <time dateTime={node.statusChangedAt}>{formatTime(node.statusChangedAt)}</time> : "Time unavailable"}</dd></div>
      </>}
      <div><dt>Health</dt><dd>Unknown</dd></div>
    </dl>
    <DirectedConnections node={node} select={select} />
  </div>;
}

export function InspectAction({ node, open, saveBeforeEdit, disabled }: {
  node: NodeTarget; open: OpenNode; saveBeforeEdit?: boolean; disabled?: boolean;
}) {
  return editorKind(node.blockType)
    ? <HoverBorderGradient disabled={disabled} onClick={(event) => open(node, true, event.currentTarget)}>
      {saveBeforeEdit ? "Save and edit" : "Edit"}
    </HoverBorderGradient>
    : <button type="button" className="draft-button" disabled={disabled}
      onClick={(event) => open(node, false, event.currentTarget)}>View details</button>;
}

export function useNodeInspection(resolve: (id: string) => NodeTarget | undefined, open?: OpenNode, erdPreview?: ReactNode) {
  const [hoverId, setHover] = useState<string>();
  const hover = hoverId ? resolve(hoverId) : undefined;
  const pointer = useMotionValue({ x: 0, y: 0 });
  const hide = () => setHover(undefined);
  function show(event: MouseEvent, node: { id: string }) {
    if (!matchMedia("(hover: hover)").matches || event.buttons) return;
    pointer.set({ x: event.clientX, y: event.clientY });
    setHover(node.id);
  }
  function move(event: MouseEvent) {
    if (event.buttons) { hide(); return; }
    pointer.set({ x: event.clientX, y: event.clientY });
  }
  function openNode(event: MouseEvent, node: { id: string }) {
    hide();
    const target = resolve(node.id);
    if (target && event.currentTarget instanceof HTMLElement) open?.(target, false, event.currentTarget);
  }
  function fromElement(element: EventTarget | null) {
    return element instanceof HTMLElement ? element.closest<HTMLElement>(".react-flow__node[data-id]") : null;
  }
  function focus(event: FocusEvent) {
    const element = fromElement(event.target);
    if (!element?.matches(":focus-visible") || !element.dataset.id) return;
    const bounds = element.getBoundingClientRect();
    pointer.set({ x: bounds.right, y: bounds.top });
    setHover(element.dataset.id);
  }
  function key(event: KeyboardEvent) {
    if (event.key === "Escape") hide();
    if (event.key !== "Enter" || !open) return;
    const element = fromElement(event.target);
    const target = element?.dataset.id && resolve(element.dataset.id);
    if (!target || !element) return;
    event.preventDefault();
    hide();
    open(target, false, element);
  }
  return {
    canvas: { onKeyDown: key, onFocusCapture: focus, onBlurCapture: hide },
    flow: { onNodeDoubleClick: openNode, onNodeMouseEnter: show, onNodeMouseMove: move, onNodeMouseLeave: hide, onNodeDragStart: hide },
    preview: <HoverImageLinks active={hover?.id} pointer={pointer}>{hover &&
      (hover.blockType === databaseDraftType ? erdPreview : <NodeReadDetails node={hover} />)}</HoverImageLinks>,
  };
}
