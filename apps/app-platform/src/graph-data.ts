export interface ProjectChoice {
  id: string;
  displayName: string;
  environments: string[];
}

export interface TenantChoice {
  slug: string;
  projects: ProjectChoice[];
}

export interface GraphSelection {
  tenant?: string;
  project?: string;
  environment?: string;
}

export interface Deployment {
  id: string;
  commit: string;
  status: "queued" | "building" | "ready" | "failed" | "canceled";
  template: string;
  templateVersion: string;
  createdAt: string;
  statusChangedAt: string | null;
}

export type ObjectObservation = { key: string; version: string | null };

export type ResourceObservation =
  | { kind: "object_bucket"; objects: ObjectObservation[]; truncated: boolean }
  | { kind: "vector_index"; modelVersion: string; dimensions: number; metric: "cosine" | "euclidean" };

export interface Resource {
  id: string;
  name: string;
  kind: "stack" | "object_bucket" | "vector_index";
  status: "planned" | "deploying" | "ready" | "failed" | "destroying" | "deleted";
  statusChangedAt: string | null;
  observation?: ResourceObservation;
}

export interface EnvironmentGraph {
  tenant: string;
  project: { id: string; displayName: string; nxProject: string; repoPath: string };
  environment: { id: string; name: string; activeDeploymentId: string | null };
  deployments: Deployment[];
  resources: Resource[];
}

export interface GraphResponse {
  catalog: TenantChoice[];
  selection: GraphSelection;
  graph: EnvironmentGraph | null;
}
