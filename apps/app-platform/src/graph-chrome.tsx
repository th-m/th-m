import { MarkerType, useReactFlow } from "@xyflow/react";
import type { Edge } from "@xyflow/react";
import { ArrowUpRight } from "lucide-react";
import { useRef } from "react";
import type { CSSProperties } from "react";
import { apiDraftType, blockCategories, fileBucketDraftType, findDraftBlock, uiDraftType } from "./draft-catalog";
import type { BlockCategory } from "./draft-catalog";
import { tablerAssetRoot } from "./table-icon-search";

const neutralColor = "#a6bad7";
const databaseAppearance = { color: "#74d7ec", icon: "database" };
const appearances = {
  auth: { color: "#f8bf7a", icon: "shield-lock" },
  data: databaseAppearance,
  "realtime-async": { color: "#76dfb5", icon: "cpu" },
  ai: { color: "#c2a1ff", icon: "robot" },
  communication: { color: neutralColor, icon: "mail" },
  configuration: { color: "#f9a8c4", icon: "settings" },
  observability: { color: "#c8df83", icon: "eye" },
  hosting: { color: "#76bdff", icon: "world" },
  apps: { color: "#b3a8f5", icon: "apps" },
  neutral: { color: neutralColor, icon: "box-multiple" },
  database: databaseAppearance,
} as const;

export type GraphTone = keyof typeof appearances;

export const infrastructurePalette = (Object.keys(blockCategories) as BlockCategory[]).map((category) => ({
  label: blockCategories[category].label, color: appearances[category].color.toLowerCase(),
}));

const liveCategories: ReadonlyMap<string, BlockCategory> = new Map([
  ["object_bucket", "data"], ["vector_index", "data"], ["deployment", "hosting"],
]);
const nodeIcons = new Map([
  ["app", "package"], ["environment", "git-branch"], ["deployment", "rocket"],
  ["stack", "building"], ["object_bucket", "box"], [fileBucketDraftType, "box"],
  [apiDraftType, "api"], [uiDraftType, "browser"],
]);

export function infrastructureAppearance(type: string) {
  const category = findDraftBlock(type)?.category ?? liveCategories.get(type);
  const tone: GraphTone = category ?? "neutral";
  return { tone, icon: nodeIcons.get(type) ?? appearances[tone].icon, category: category && blockCategories[category].label };
}

export function infrastructureTypeLabel(type: string, category?: string) {
  return category && category !== type ? `${type} · ${category}` : type;
}

export function graphTone(tone: GraphTone) {
  return { "data-tone": tone, style: { "--graph-tone": appearances[tone].color } as CSSProperties };
}

export function GraphGlyph({ id }: { id: string }) {
  return <span className="graph-glyph" aria-hidden="true" style={{
    "--graph-glyph": `url("${tablerAssetRoot}${id}.svg")`,
  } as CSSProperties} />;
}

export function NodeIcon({ tone, icon }: { tone: GraphTone; icon?: string }) {
  return <span className="node-icon" {...graphTone(tone)}><GraphGlyph id={icon ?? appearances[tone].icon} /></span>;
}

export type ConnectedItem = { id: string; name: string; type: string; tone: GraphTone };
export type ConnectionRow = ConnectedItem & { key: string };

export function nodeConnections(selected: string, nodes: ConnectedItem[], edges: Edge[]): ConnectionRow[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return edges.flatMap((edge) => {
    const otherId = edge.source === selected ? edge.target : edge.target === selected ? edge.source : undefined;
    const item = otherId && byId.get(otherId);
    return item ? [{ ...item, key: edge.id }] : [];
  });
}

export function GraphConnections({ rows, select, title = "Connections" }: {
  rows: ConnectionRow[];
  select?: (id: string) => void;
  title?: string;
}) {
  return (
    <section className="graph-connections" aria-label={title}>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="empty-history">No connections.</p> : (
        <ul>
          {rows.map((row) => <li key={row.key}>
            <button type="button" {...graphTone(row.tone)} disabled={!select} onClick={() => select?.(row.id)}>
              <span className="connection-dot" aria-hidden="true" />
              <span className="connection-copy"><small>{row.type}</small> <strong>{row.name}</strong></span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </li>)}
        </ul>
      )}
    </section>
  );
}

export function useGraphReveal() {
  const viewport = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  async function reveal(id: string) {
    const node = flow.getInternalNode(id);
    if (!node) return;
    const { x, y } = node.internals.positionAbsolute;
    await flow.setCenter(x + (node.measured?.width ?? 0) / 2, y + (node.measured?.height ?? 0) / 2, {
      zoom: flow.getZoom(),
    });
    const element = Array.from(viewport.current?.querySelectorAll<HTMLElement>(".react-flow__node") ?? [])
      .find((item) => item.dataset.id === id);
    element?.focus({ preventScroll: true });
  }
  return { viewport, reveal };
}

export function accentedEdges(edges: Edge[], selected: string | undefined, tones: ReadonlyMap<string, GraphTone>) {
  return edges.map((edge) => {
    const active = edge.selected || edge.source === selected || edge.target === selected;
    const targetColor = appearances[tones.get(edge.target) ?? "neutral"].color;
    const sourceColor = appearances[tones.get(edge.source) ?? "neutral"].color;
    const color = active ? (targetColor === neutralColor ? sourceColor : targetColor) : "#8198b7";
    return {
      ...edge,
      style: { ...edge.style, stroke: color, strokeWidth: edge.selected ? 3 : active ? 1.8 : 1.3 },
      markerEnd: { type: MarkerType.Arrow, width: 17, height: 17, color },
    };
  });
}
