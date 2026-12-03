import { Handle, Position } from "@xyflow/react";
import type { Edge, Node, NodeProps } from "@xyflow/react";
import { draftTypeLabel } from "./draft-catalog";
import type { DraftNode } from "./draft-data";
import { graphTone, infrastructureAppearance, NodeIcon } from "./graph-chrome";

export type DesignNode = Node<{ blockType: string; label: string }, "draft">;

export const designEdgeOptions = { type: "smoothstep" };

export function designConnectionItems(nodes: DesignNode[]) {
  return nodes.map(({ id, data }) => ({
    id, name: data.label, type: draftTypeLabel(data.blockType), ...infrastructureAppearance(data.blockType),
  }));
}

export function toDesignNode(node: DraftNode): DesignNode {
  return {
    id: node.id,
    type: "draft",
    position: { x: node.x, y: node.y },
    ariaLabel: `${draftTypeLabel(node.type)} ${node.label}`,
    data: { blockType: node.type, label: node.label },
  };
}

export function labelDesignEdges(edges: Edge[], labels: ReadonlyMap<string, string>) {
  return edges.map((edge) => ({
    ...edge, ariaLabel: `${labels.get(edge.source)} to ${labels.get(edge.target)}`,
  }));
}

function DesignCard({ data, isConnectable }: NodeProps<DesignNode>) {
  const { tone, icon } = infrastructureAppearance(data.blockType);
  return (
    <div className="graph-card draft-card" {...graphTone(tone)}>
      <Handle type="target" position={Position.Left} isConnectable={isConnectable} />
      <div className="card-main">
        <NodeIcon tone={tone} icon={icon} />
        <span className="node-copy">
          <span className="node-type">{draftTypeLabel(data.blockType)}</span>
          <strong>{data.label || "Untitled node"}</strong>
        </span>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={isConnectable} />
    </div>
  );
}

export const designNodeTypes = { draft: DesignCard };
