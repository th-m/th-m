export interface AppChoice {
  slug: string;
  environments: string[];
}

export interface TenantChoice {
  slug: string;
  apps: AppChoice[];
}

export interface GraphSelection {
  tenant?: string;
  app?: string;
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

export interface Resource {
  id: string;
  name: string;
  kind: "stack" | "object_bucket" | "vector_index";
  status: "planned" | "deploying" | "ready" | "failed" | "destroying" | "deleted";
  statusChangedAt: string | null;
}

export interface EnvironmentGraph {
  tenant: string;
  app: { id: string; slug: string; nxProject: string; repoPath: string };
  environment: { id: string; name: string; activeDeploymentId: string | null };
  deployments: Deployment[];
  resources: Resource[];
}

export interface GraphResponse {
  catalog: TenantChoice[];
  selection: GraphSelection;
  graph: EnvironmentGraph | null;
}
