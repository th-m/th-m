import type postgres from "postgres";
import type {
  Deployment,
  GraphResponse,
  GraphSelection,
  Resource,
  TenantChoice,
} from "../graph-data.ts";

export class GraphSelectionNotFound extends Error {}

interface EnvironmentRow {
  app_id: string;
  app_slug: string;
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

type ResourceRow = Omit<Resource, "statusChangedAt"> & { status_changed_at: Date | null };

export async function findGraphApp(sql: postgres.ISql, tenant: string, app: string) {
  const [scope] = await sql<{ tenant_id: string; app_id: string }[]>`
    SELECT tenant.id AS tenant_id, app.id AS app_id
    FROM app_platform.tenants AS tenant
    JOIN app_platform.apps AS app ON app.tenant_id = tenant.id
    WHERE tenant.slug = ${tenant} AND app.slug = ${app}
  `;
  if (!scope) throw new GraphSelectionNotFound();
  return scope;
}

export async function findGraphEnvironment(
  sql: postgres.ISql,
  tenant: string,
  app: string,
  environment: string,
) {
  const [context] = await sql<EnvironmentRow[]>`
    SELECT tenant.id AS tenant_id, app.id AS app_id, app.slug AS app_slug, app.nx_project, app.repo_path,
           environment.id AS environment_id, environment.name AS environment_name, environment.active_deployment_id
    FROM app_platform.tenants AS tenant
    JOIN app_platform.apps AS app ON app.tenant_id = tenant.id
    JOIN app_platform.environments AS environment
      ON environment.tenant_id = tenant.id AND environment.app_id = app.id
    WHERE tenant.slug = ${tenant} AND app.slug = ${app} AND environment.name = ${environment}
  `;
  if (!context) throw new GraphSelectionNotFound();
  return context;
}

export async function readGraph(sql: postgres.Sql, request: GraphSelection): Promise<GraphResponse> {
  return sql.begin("isolation level repeatable read read only", async (db) => {
    const catalog = await db<TenantChoice[]>`
      SELECT tenant.slug, coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'slug', app.slug,
          'environments', coalesce((
            SELECT jsonb_agg(environment.name ORDER BY
              CASE environment.name WHEN 'preview' THEN 0 WHEN 'staging' THEN 1 ELSE 2 END, environment.name)
            FROM app_platform.environments AS environment
            WHERE environment.tenant_id = app.tenant_id AND environment.app_id = app.id
          ), '[]')
        ) ORDER BY app.slug)
        FROM app_platform.apps AS app
        WHERE app.tenant_id = tenant.id
      ), '[]') AS apps
      FROM app_platform.tenants AS tenant
      ORDER BY tenant.slug
    `;

    const tenant = request.tenant ? catalog.find((row) => row.slug === request.tenant) : catalog[0];
    if (!tenant) {
      if (request.tenant) throw new GraphSelectionNotFound();
      return { catalog, selection: {}, graph: null };
    }

    const app = request.app ? tenant.apps.find((row) => row.slug === request.app) : tenant.apps[0];
    if (request.app && !app) throw new GraphSelectionNotFound();
    const environments = app?.environments ?? [];
    const environment = request.environment ?? environments[0];
    if (request.environment && !environments.includes(request.environment)) throw new GraphSelectionNotFound();

    const selection = { tenant: tenant.slug, app: app?.slug, environment };
    if (!app || !environment) return { catalog, selection, graph: null };

    const context = await findGraphEnvironment(db, tenant.slug, app.slug, environment);

    const [{ available }] = await db<{ available: boolean }[]>`
      SELECT count(*) = 2 AS available
      FROM information_schema.columns
      WHERE table_schema = 'app_platform' AND table_name IN ('deployments', 'resource_bindings')
        AND column_name = 'status_changed_at'
    `;
    const statusTimestamp = available ? db`status_changed_at` : db`NULL::timestamptz AS status_changed_at`;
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

    return {
      catalog,
      selection,
      graph: {
        tenant: tenant.slug,
        app: { id: context.app_id, slug: context.app_slug, nxProject: context.nx_project, repoPath: context.repo_path },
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
        resources: resources.map(({ status_changed_at, ...resource }) => ({
          ...resource, statusChangedAt: status_changed_at?.toISOString() ?? null,
        })),
      },
    };
  });
}
