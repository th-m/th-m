import type postgres from "postgres";
import type {
  Deployment,
  GraphResponse,
  GraphSelection,
  Resource,
  ResourceObservation,
  TenantChoice,
} from "../graph-data.ts";

export class GraphSelectionNotFound extends Error {}

interface EnvironmentRow {
  project_id: string;
  project_display_name: string;
  nx_project: string;
  repo_path: string;
  environment_id: string;
  environment_name: string;
  active_deployment_id: string | null;
  tenant_id: string;
}

interface DeploymentRow {
  id: string;
  commit_sha: string;
  build_status: Deployment["status"];
  template_key: string;
  template_version: string;
  created_at: Date;
  status_changed_at: Date | null;
}

type ResourceRow = Omit<Resource, "statusChangedAt" | "observation"> & { status_changed_at: Date | null };
type ObjectArtifactRow = { bucket_binding_id: string; object_key: string; version_id: string | null };
type VectorIndexRow = {
  resource_binding_id: string;
  model_version: string;
  dimensions: number;
  distance_metric: Extract<ResourceObservation, { kind: "vector_index" }>["metric"];
};
const inventoryLimit = 100;

async function readObservations(
  db: postgres.ISql,
  context: EnvironmentRow,
  resources: ResourceRow[],
  grants: { artifact_inventory: boolean; vector_metadata: boolean },
) {
  const observations = new Map<string, ResourceObservation>();
  const buckets = resources.filter(({ kind }) => kind === "object_bucket");
  if (grants.artifact_inventory && buckets.length > 0) {
    for (const { id } of buckets) observations.set(id, { kind: "object_bucket", objects: [], truncated: false });
    const rows = await db<ObjectArtifactRow[]>`
      SELECT bucket.id AS bucket_binding_id, metadata.object_key, metadata.version_id
      FROM app_platform.resource_bindings AS bucket
      CROSS JOIN LATERAL (
        SELECT object_key, version_id FROM app_platform.object_artifacts
        WHERE tenant_id = bucket.tenant_id AND environment_id = bucket.environment_id AND bucket_binding_id = bucket.id
        ORDER BY object_key, version_id
        LIMIT ${inventoryLimit + 1}
      ) AS metadata
      WHERE bucket.tenant_id = ${context.tenant_id} AND bucket.environment_id = ${context.environment_id}
        AND bucket.id IN ${db(buckets.map(({ id }) => id))}
      ORDER BY bucket.id, metadata.object_key, metadata.version_id
    `;
    for (const row of rows) {
      const observation = observations.get(row.bucket_binding_id);
      if (observation?.kind !== "object_bucket") continue;
      if (observation.objects.length < inventoryLimit) observation.objects.push({ key: row.object_key, version: row.version_id });
      else observation.truncated = true;
    }
  }
  const indexes = resources.filter(({ kind }) => kind === "vector_index").map(({ id }) => id);
  if (grants.vector_metadata && indexes.length > 0) {
    const rows = await db<VectorIndexRow[]>`
      SELECT resource_binding_id, model_version, dimensions, distance_metric
      FROM app_platform.vector_indexes
      WHERE tenant_id = ${context.tenant_id} AND environment_id = ${context.environment_id}
        AND resource_binding_id IN ${db(indexes)}
    `;
    for (const row of rows) observations.set(row.resource_binding_id, {
      kind: "vector_index", modelVersion: row.model_version, dimensions: row.dimensions, metric: row.distance_metric,
    });
  }
  return observations;
}

export async function findGraphProject(sql: postgres.ISql, tenant: string, project: string) {
  const [scope] = await sql<{ tenant_id: string; project_id: string }[]>`
    SELECT tenant.id AS tenant_id, project.id AS project_id
    FROM app_platform.tenants AS tenant
    JOIN app_platform.projects AS project ON project.tenant_id = tenant.id
    WHERE tenant.slug = ${tenant} AND project.id = ${project}
  `;
  if (!scope) throw new GraphSelectionNotFound();
  return scope;
}

export async function findGraphEnvironment(
  sql: postgres.ISql,
  tenant: string,
  project: string,
  environment: string,
) {
  const [context] = await sql<EnvironmentRow[]>`
    SELECT tenant.id AS tenant_id, project.id AS project_id, project.display_name AS project_display_name, project.nx_project, project.repo_path,
           environment.id AS environment_id, environment.name AS environment_name, environment.active_deployment_id
    FROM app_platform.tenants AS tenant
    JOIN app_platform.projects AS project ON project.tenant_id = tenant.id
    JOIN app_platform.environments AS environment
      ON environment.tenant_id = tenant.id AND environment.project_id = project.id
    WHERE tenant.slug = ${tenant} AND project.id = ${project} AND environment.name = ${environment}
  `;
  if (!context) throw new GraphSelectionNotFound();
  return context;
}

export async function readGraph(sql: postgres.Sql, request: GraphSelection): Promise<GraphResponse> {
  return sql.begin("isolation level repeatable read read only", async (db) => {
    const catalog = await db<TenantChoice[]>`
      SELECT tenant.slug, coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'id', project.id,
          'displayName', project.display_name,
          'environments', coalesce((
            SELECT jsonb_agg(environment.name ORDER BY
              CASE environment.name WHEN 'preview' THEN 0 WHEN 'staging' THEN 1 ELSE 2 END, environment.name)
            FROM app_platform.environments AS environment
            WHERE environment.tenant_id = project.tenant_id AND environment.project_id = project.id
          ), '[]')
        ) ORDER BY project.id)
        FROM app_platform.projects AS project
        WHERE project.tenant_id = tenant.id
      ), '[]') AS projects
      FROM app_platform.tenants AS tenant
      ORDER BY tenant.slug
    `;

    const tenant = request.tenant ? catalog.find((row) => row.slug === request.tenant) : catalog[0];
    if (!tenant) {
      if (request.tenant) throw new GraphSelectionNotFound();
      return { catalog, selection: {}, graph: null };
    }

    const project = request.project ? tenant.projects.find((row) => row.id === request.project) : tenant.projects[0];
    if (request.project && !project) throw new GraphSelectionNotFound();
    const environments = project?.environments ?? [];
    const environment = request.environment ?? environments[0];
    if (request.environment && !environments.includes(request.environment)) throw new GraphSelectionNotFound();

    const selection = { tenant: tenant.slug, project: project?.id, environment };
    if (!project || !environment) return { catalog, selection, graph: null };

    const context = await findGraphEnvironment(db, tenant.slug, project.id, environment);

    const [grants] = await db<{ timestamps: boolean; artifact_inventory: boolean; vector_metadata: boolean }[]>`
      SELECT
        count(*) FILTER (
          WHERE table_name IN ('deployments', 'resource_bindings') AND column_name = 'status_changed_at'
        ) = 2 AS timestamps,
        count(*) FILTER (WHERE table_name = 'object_artifacts' AND column_name IN (
          'tenant_id', 'environment_id', 'bucket_binding_id', 'object_key', 'version_id'
        )) = 5 AS artifact_inventory,
        count(*) FILTER (WHERE table_name = 'vector_indexes' AND column_name IN (
          'tenant_id', 'environment_id', 'resource_binding_id', 'model_version', 'dimensions', 'distance_metric'
        )) = 6 AS vector_metadata
      FROM information_schema.columns
      WHERE table_schema = 'app_platform'
        AND table_name IN ('deployments', 'resource_bindings', 'object_artifacts', 'vector_indexes')
    `;
    const statusTimestamp = grants.timestamps ? db`status_changed_at` : db`NULL::timestamptz AS status_changed_at`;
    const deployments = await db<DeploymentRow[]>`
      SELECT id, commit_sha, build_status, template_key, template_version, created_at, ${statusTimestamp}
      FROM app_platform.deployments
      WHERE tenant_id = ${context.tenant_id} AND environment_id = ${context.environment_id}
      ORDER BY created_at DESC, id DESC
    `;
    const resources = await db<ResourceRow[]>`
      SELECT id, logical_key AS name, kind, status, ${statusTimestamp}
      FROM app_platform.resource_bindings
      WHERE tenant_id = ${context.tenant_id} AND environment_id = ${context.environment_id} AND status <> 'deleted'
      ORDER BY kind, logical_key, id
    `;
    const observations = await readObservations(db, context, resources, grants);

    return {
      catalog,
      selection,
      graph: {
        tenant: tenant.slug,
        project: { id: context.project_id, displayName: context.project_display_name, nxProject: context.nx_project, repoPath: context.repo_path },
        environment: {
          id: context.environment_id,
          name: context.environment_name,
          activeDeploymentId: context.active_deployment_id,
        },
        deployments: deployments.map((row) => ({
          id: row.id,
          commit: row.commit_sha,
          status: row.build_status,
          template: row.template_key,
          templateVersion: row.template_version,
          createdAt: row.created_at.toISOString(),
          statusChangedAt: row.status_changed_at?.toISOString() ?? null,
        })),
        resources: resources.map(({ status_changed_at, ...resource }) => {
          const observation = observations.get(resource.id);
          return {
            ...resource, statusChangedAt: status_changed_at?.toISOString() ?? null,
            ...(observation && { observation }),
          };
        }),
      },
    };
  });
}
