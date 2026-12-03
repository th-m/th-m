import type { NodeSettings } from "../../node-editor-data.ts";

export type ApiArtifactScope = { tenant: string; project: string; environment: string };

export type ApiArtifactSummary = {
  id: string;
  label: string;
  sample: boolean;
  repository: string;
  revision: string;
  path: string;
  sha256: string;
};

export type ApiJson = null | boolean | number | string | ApiJson[] | { [key: string]: ApiJson };
export type ApiObject = { [key: string]: ApiJson };

export type ApiOperation = {
  operationId: string;
  method: string;
  path: string;
  summary: string;
  parameters: ApiObject[];
  requestBody?: ApiObject;
  responses: { status: string; definition: ApiObject }[];
  security: Record<string, string[]>[];
  inputFingerprint: string;
  outputFingerprint: string;
};

export type ApiArtifactDetail = {
  artifact: ApiArtifactSummary;
  openapi: string;
  title: string;
  version: string;
  operations: ApiOperation[];
  schemas: ApiObject;
  securitySchemes: ApiObject;
};

export const sampleApiArtifactId = "sample-directory";

export function isApiArtifactId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
}

export function isApiArtifactDigest(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function validateApiSettings(settings: NodeSettings): string | undefined {
  if (Object.keys(settings).some((key) => !["artifactId", "artifactSha256"].includes(key))) {
    return "The API node accepts only an approved artifact reference.";
  }
  if (settings.artifactId !== undefined && !isApiArtifactId(settings.artifactId)) return "Choose an approved API artifact.";
  if (settings.artifactSha256 !== undefined && (!settings.artifactId || !isApiArtifactDigest(settings.artifactSha256))) {
    return "The API artifact digest is invalid.";
  }
}

function artifactUrl({ tenant, project, environment }: ApiArtifactScope, artifactId?: string) {
  const query = new URLSearchParams({ tenant, project, environment });
  if (artifactId) query.set("artifact", artifactId);
  return "/api/api-artifacts?" + query;
}

async function loadArtifact<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    const problem = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(problem?.error ?? "Could not load the API artifact.");
  }
  return response.json();
}

export function listApiArtifacts(scope: ApiArtifactScope, signal?: AbortSignal): Promise<ApiArtifactSummary[]> {
  return loadArtifact(artifactUrl(scope), signal);
}

export function readApiArtifact(scope: ApiArtifactScope, artifactId: string, signal?: AbortSignal): Promise<ApiArtifactDetail> {
  return loadArtifact(artifactUrl(scope, artifactId), signal);
}
