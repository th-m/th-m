import { isDraftNodeType } from "./draft-catalog.ts";

export const draftFormatVersion = 1;
export const draftBodyLimit = 262144;
export const maxDraftNodes = 128;
export const maxDraftEdges = 512;
export const maxDraftLabelLength = 96;
export const maxDraftCoordinate = 100000;

export interface DraftNode {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
}

export interface DraftEdge {
  id: string;
  source: string;
  target: string;
}

export interface DraftDocument {
  nodes: DraftNode[];
  edges: DraftEdge[];
}

export function withoutDraftContextNodes(document: DraftDocument): DraftDocument {
  const nodes = document.nodes.filter(({ type }) => type !== "app" && type !== "environment" && type !== "deployment");
  const ids = new Set(nodes.map(({ id }) => id));
  return { nodes, edges: document.edges.filter(({ source, target }) => ids.has(source) && ids.has(target)) };
}

export interface SavedDraft {
  revision: number;
  document: DraftDocument;
}

export interface DraftSave {
  expectedRevision: number | null;
  document: DraftDocument;
}

export function isDraftRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2147483647;
}

export function parsePromotionRequest(value: unknown): number | null {
  if (!isRecord(value, ["expectedRevision"])) return null;
  return isDraftRevision(value.expectedRevision) ? value.expectedRevision : null;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

export function isRecord(value: unknown, keys: string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isDraftLabel(value: unknown): value is string {
  return typeof value === "string" && value.length <= maxDraftLabelLength
    && value.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(value);
}

function isCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= maxDraftCoordinate;
}

export function parseDraft(value: unknown): DraftDocument | null {
  if (!isRecord(value, ["nodes", "edges"]) || !Array.isArray(value.nodes) || !Array.isArray(value.edges)
      || value.nodes.length > maxDraftNodes || value.edges.length > maxDraftEdges) return null;

  const nodes: DraftNode[] = [];
  const edges: DraftEdge[] = [];
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  const pairs = new Set<string>();
  for (const node of value.nodes) {
    if (!isRecord(node, ["id", "type", "label", "x", "y"]) || !isId(node.id) || nodeIds.has(node.id)
        || typeof node.type !== "string" || !isDraftNodeType(node.type) || !isDraftLabel(node.label)
        || !isCoordinate(node.x) || !isCoordinate(node.y)) return null;
    nodeIds.add(node.id);
    nodes.push({ id: node.id, type: node.type, label: node.label, x: node.x, y: node.y });
  }
  for (const edge of value.edges) {
    if (!isRecord(edge, ["id", "source", "target"]) || !isId(edge.id) || edgeIds.has(edge.id)
        || !isId(edge.source) || !isId(edge.target) || edge.source === edge.target
        || !nodeIds.has(edge.source) || !nodeIds.has(edge.target)) return null;
    const pair = `${edge.source}:${edge.target}`;
    if (pairs.has(pair)) return null;
    pairs.add(pair);
    edgeIds.add(edge.id);
    edges.push({ id: edge.id, source: edge.source, target: edge.target });
  }
  return { nodes, edges };
}

export function parseDraftSave(value: unknown): DraftSave | null {
  if (!isRecord(value, ["expectedRevision", "document"])) return null;
  const revision = value.expectedRevision;
  if (revision !== null && !isDraftRevision(revision)) return null;
  const document = parseDraft(value.document);
  return document ? { expectedRevision: revision, document } : null;
}
