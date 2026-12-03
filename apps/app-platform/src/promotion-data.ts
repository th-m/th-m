import type { DraftDocument } from "./draft-data";
import type { EnvironmentGraph } from "./graph-data";

export interface PromotionSummary {
  revision: number;
  promotedAt: string;
}

export interface PromotedGraph extends PromotionSummary {
  document: DraftDocument;
}

export interface PromotionHistory {
  history: PromotionSummary[];
  snapshot: PromotedGraph | null;
}

export interface PromotionResult {
  promotedRevision: number;
  intendedRevision: number;
}

export function promotionEndpoint(graph: EnvironmentGraph, revision?: number) {
  const query = new URLSearchParams({
    tenant: graph.tenant, project: graph.project.id, environment: graph.environment.name,
  });
  if (revision !== undefined) query.set("revision", String(revision));
  return `/api/graph-promotions?${query}`;
}
