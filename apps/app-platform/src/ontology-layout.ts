import type { ELK, ElkExtendedEdge, ElkNode, ElkPoint } from "elkjs/lib/elk-api.js";

export type PillSize = { id: string; width: number; height: number };
export type OntologyLink = { id: string; source: string; target: string };
type PlacedPill = PillSize & ElkPoint;
type RoutedLink = OntologyLink & { sections: ElkPoint[][] };
type Segment = { edge: OntologyLink; a: ElkPoint; b: ElkPoint; horizontal: boolean };

export type OntologyLayout = {
  pills: Map<string, PlacedPill>;
  routes: Map<string, RoutedLink>;
  width: number;
  height: number;
};

function segments(routes: Map<string, RoutedLink>): Segment[] {
  return [...routes.values()].flatMap((edge) => edge.sections.flatMap((points) => points.slice(1).flatMap((b, i) => {
    const a = points[i];
    return a.x === b.x && a.y === b.y ? [] : [{ edge, a, b, horizontal: a.y === b.y }];
  })));
}

function overlaps(startA: number, endA: number, startB: number, endB: number) {
  return Math.max(Math.min(startA, endA), Math.min(startB, endB)) < Math.min(Math.max(startA, endA), Math.max(startB, endB));
}

function between(value: number, a: number, b: number) {
  return Math.min(a, b) < value && value < Math.max(a, b);
}

export function measureOntologyLayout(layout: OntologyLayout) {
  const lines = segments(layout.routes);
  const pills = [...layout.pills.values()];
  let crossings = 0;
  let sharedSegments = 0;
  let pillHits = 0;
  for (const line of lines) {
    const { edge, a, b, horizontal } = line;
    for (const pill of pills) {
      if (pill.id === edge.source || pill.id === edge.target) continue;
      if (horizontal
        ? between(a.y, pill.y, pill.y + pill.height) && overlaps(a.x, b.x, pill.x, pill.x + pill.width)
        : between(a.x, pill.x, pill.x + pill.width) && overlaps(a.y, b.y, pill.y, pill.y + pill.height)) pillHits++;
    }
  }
  for (let i = 0; i < lines.length; i++) {
    const { a, b, edge, horizontal } = lines[i];
    for (let j = i + 1; j < lines.length; j++) {
      const second = lines[j];
      if (edge.id === second.edge.id) continue;
      if (horizontal === second.horizontal) {
        if (horizontal ? a.y === second.a.y && overlaps(a.x, b.x, second.a.x, second.b.x)
          : a.x === second.a.x && overlaps(a.y, b.y, second.a.y, second.b.y)) sharedSegments++;
      } else {
        const h = horizontal ? lines[i] : second;
        const v = horizontal ? second : lines[i];
        if (between(v.a.x, h.a.x, h.b.x) && between(h.a.y, v.a.y, v.b.y)) crossings++;
      }
    }
  }
  return { pillHits, crossings, sharedSegments };
}

// Align ELK's floating-point coordinates before scoring and rendering its orthogonal segments.
const roundCoordinate = (coordinate: number) => Math.round(coordinate * 1_000) / 1_000;

function routeSections(edge: ElkExtendedEdge) {
  return (edge.sections ?? []).map((section) => [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
    .map(({ x, y }) => ({ x: roundCoordinate(x), y: roundCoordinate(y) })));
}

export async function layoutOntology(engine: ELK, nodes: PillSize[], links: OntologyLink[]): Promise<OntologyLayout> {
  const nodeSizes = new Map(nodes.map((node) => [node.id, node]));
  const candidates = [
    { direction: "RIGHT", seed: "1", placement: "BRANDES_KOEPF" },
    { direction: "RIGHT", seed: "5", placement: "BRANDES_KOEPF" },
    { direction: "RIGHT", seed: "17", placement: "LINEAR_SEGMENTS" },
    { direction: "DOWN", seed: "1", placement: "BRANDES_KOEPF" },
    { direction: "DOWN", seed: "5", placement: "BRANDES_KOEPF" },
  ];
  const layouts = await Promise.all(candidates.map(async ({ direction, seed, placement }) => {
    const request: ElkNode & { children: ElkNode[] } = {
      id: "ontology",
      layoutOptions: {
        "elk.algorithm": "layered",
        "elk.direction": direction,
        "elk.edgeRouting": "ORTHOGONAL",
        "elk.randomSeed": seed,
        "elk.spacing.nodeNode": "28",
        "elk.spacing.edgeEdge": "12",
        "elk.spacing.edgeNode": "12",
        "elk.layered.spacing.nodeNodeBetweenLayers": "54",
        "elk.layered.spacing.edgeNodeBetweenLayers": "14",
        "elk.layered.spacing.edgeEdgeBetweenLayers": "12",
        "elk.layered.nodePlacement.strategy": placement,
        "elk.layered.mergeEdges": "false",
      },
      children: nodes.map(({ id, width, height }) => ({ id, width, height })),
      edges: links.map(({ id, source, target }) => ({ id, sources: [source], targets: [target] })),
    };
    const graph = await engine.layout(request);
    const pills = new Map((graph.children ?? []).map(({ id, x, y }) => [id, { ...nodeSizes.get(id)!, x: roundCoordinate(x ?? 0), y: roundCoordinate(y ?? 0) }]));
    const routes = new Map((graph.edges ?? []).map((edge) => [
      edge.id, { id: edge.id, source: edge.sources[0], target: edge.targets[0], sections: routeSections(edge) },
    ]));
    const layout = { pills, routes, width: graph.width ?? 1, height: graph.height ?? 1 };
    const metrics = measureOntologyLayout(layout);
    return { layout, ...metrics };
  }));
  const complete = layouts.filter(({ layout }) => layout.pills.size === nodes.length && layout.routes.size === links.length
    && [...layout.routes.values()].every(({ sections }) => sections.length > 0));
  complete.sort((a, b) => a.pillHits - b.pillHits || a.crossings - b.crossings || a.sharedSegments - b.sharedSegments
    || Math.max(a.layout.width / 1.4, a.layout.height) - Math.max(b.layout.width / 1.4, b.layout.height));
  const best = complete[0];
  if (!best || best.pillHits) throw new Error("The relationships could not be routed around the entities.");
  return best.layout;
}
