import preview from "../fixtures/hosted-preview.json";
import { isDraftRevision, parseDraft } from "./draft-data";
import type { DraftSave, SavedDraft } from "./draft-data";
import type { EnvironmentGraph, GraphResponse, GraphSelection } from "./graph-data";

export const hostedDemo = import.meta.env.MODE === "hosted-demo";

const graph = preview as EnvironmentGraph;
const selection = { tenant: graph.tenant, project: graph.project.id, environment: graph.environment.name };

export function readHostedGraph(request: GraphSelection): GraphResponse {
  if ((request.tenant && request.tenant !== selection.tenant)
      || (request.project && request.project !== selection.project)
      || (request.environment && request.environment !== selection.environment)) {
    throw new Error("Choose Atlas Demo, Ogentic Platform, and Preview.");
  }
  return {
    catalog: [{
      slug: selection.tenant,
      projects: [{ id: selection.project, displayName: graph.project.displayName, environments: [selection.environment] }],
    }],
    selection,
    graph,
  };
}

export function loadHostedDraft(endpoint: string): SavedDraft | null {
  const stored = sessionStorage.getItem(`app-platform-demo:${endpoint}`);
  if (!stored) return null;
  const { revision, document } = JSON.parse(stored) as SavedDraft;
  const draft = parseDraft(document);
  return isDraftRevision(revision) && draft ? { revision, document: draft } : null;
}

export function saveHostedDraft(endpoint: string, save: DraftSave): Response {
  const revision = loadHostedDraft(endpoint)?.revision ?? null;
  if (revision !== save.expectedRevision) {
    return Response.json({ error: "The saved draft changed. Reload it before saving again." }, { status: 409 });
  }
  const saved: SavedDraft = { revision: (revision ?? 0) + 1, document: save.document };
  sessionStorage.setItem(`app-platform-demo:${endpoint}`, JSON.stringify(saved));
  return Response.json(saved);
}
