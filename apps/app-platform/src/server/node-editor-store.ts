import type postgres from "postgres";
import { mappedNodeKey } from "../node-editor-data.ts";
import type {
  NodeEditorIdentity, NodeEditorRecord, NodeNameSave, NodeSettings, NodeSettingsSave,
  SavedNodeName, SavedNodeSettings, SavedStackTemplate, StackTemplateSave,
} from "../node-editor-data.ts";

export type NodeEditorScope = { tenant_id: string; project_id: string; environment_id: string };

export class NodeEditorConflict extends Error {
  constructor() {
    super("This editor changed since you opened it. Reload the saved revision before saving.");
  }
}

export async function nodeEditorStorageAvailable(sql: postgres.ISql): Promise<boolean> {
  const [row] = await sql<{ available: boolean }[]>`
    SELECT to_regclass('app_platform.infrastructure_node_names') IS NOT NULL AS available
  `;
  return row.available;
}

export async function loadResourceNodeKeys(sql: postgres.ISql, scope: NodeEditorScope): Promise<Map<string, string>> {
  const rows = await sql<{ binding_id: string; binding_kind: string; logical_node_id: string }[]>`
    SELECT binding_id, binding_kind, logical_node_id
    FROM app_platform.infrastructure_resource_identities
    WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
  `;
  return new Map(rows.map(({ binding_id, binding_kind, logical_node_id }) =>
    [binding_id, mappedNodeKey(binding_kind, logical_node_id)]));
}

export async function loadNodeNames(sql: postgres.ISql, scope: NodeEditorScope): Promise<Map<string, string>> {
  const rows = await sql<{ node_key: string; display_name: string }[]>`
    SELECT node_key, display_name FROM app_platform.infrastructure_node_names
    WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id}
  `;
  return new Map(rows.map(({ node_key, display_name }) => [node_key, display_name]));
}

export async function loadNodeEditor(
  sql: postgres.ISql, scope: NodeEditorScope, { logicalKey }: NodeEditorIdentity,
): Promise<NodeEditorRecord> {
  const [name] = await sql<{ revision: number; display_name: string }[]>`
    SELECT revision, display_name FROM app_platform.infrastructure_node_names
    WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id} AND node_key = ${logicalKey}
  `;
  const [settings] = await sql<SavedNodeSettings[]>`
    SELECT revision, settings FROM app_platform.infrastructure_node_settings
    WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND node_key = ${logicalKey}
  `;
  return { name: name ? { revision: name.revision, displayName: name.display_name } : null, settings: settings ?? null };
}

export async function saveNodeName(
  sql: postgres.ISql, scope: NodeEditorScope, { logicalKey }: NodeEditorIdentity, save: NodeNameSave,
): Promise<SavedNodeName> {
  const [row] = save.expectedRevision === null
    ? await sql<{ revision: number }[]>`
        INSERT INTO app_platform.infrastructure_node_names (tenant_id, project_id, node_key, display_name)
        VALUES (${scope.tenant_id}, ${scope.project_id}, ${logicalKey}, ${save.displayName})
        ON CONFLICT (tenant_id, project_id, node_key) DO NOTHING
        RETURNING revision
      `
    : await sql<{ revision: number }[]>`
        UPDATE app_platform.infrastructure_node_names SET display_name = ${save.displayName}, revision = revision + 1
        WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id} AND node_key = ${logicalKey}
          AND revision = ${save.expectedRevision}
        RETURNING revision
      `;
  if (!row) throw new NodeEditorConflict();
  return { revision: row.revision, displayName: save.displayName };
}

export async function saveNodeSettings(
  sql: postgres.ISql, scope: NodeEditorScope, { logicalKey }: NodeEditorIdentity, save: NodeSettingsSave,
): Promise<SavedNodeSettings> {
  const settings = JSON.stringify(save.settings);
  const [row] = save.expectedRevision === null
    ? await sql<{ revision: number; settings: NodeSettings }[]>`
        INSERT INTO app_platform.infrastructure_node_settings (tenant_id, environment_id, node_key, settings)
        VALUES (${scope.tenant_id}, ${scope.environment_id}, ${logicalKey}, ${settings}::text::jsonb)
        ON CONFLICT (tenant_id, environment_id, node_key) DO NOTHING
        RETURNING revision, settings
      `
    : await sql<{ revision: number; settings: NodeSettings }[]>`
        UPDATE app_platform.infrastructure_node_settings SET settings = ${settings}::text::jsonb, revision = revision + 1
        WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND node_key = ${logicalKey}
          AND revision = ${save.expectedRevision}
        RETURNING revision, settings
      `;
  if (!row) throw new NodeEditorConflict();
  return row;
}

export async function loadStackTemplate(
  sql: postgres.ISql, scope: NodeEditorScope, stackKey: string, revision?: number,
): Promise<SavedStackTemplate | null> {
  const matchingRevision = revision === undefined ? sql`` : sql`AND revision = ${revision}`;
  const [row] = await sql<SavedStackTemplate[]>`
    SELECT revision, template_body AS content FROM app_platform.infrastructure_stack_templates
    WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND stack_key = ${stackKey}
      ${matchingRevision}
    ORDER BY revision DESC LIMIT 1
  `;
  return row ?? null;
}

export async function saveStackTemplate(
  sql: postgres.ISql, scope: NodeEditorScope, stackKey: string, save: StackTemplateSave,
): Promise<SavedStackTemplate> {
  const expected = save.expectedRevision ?? 0;
  const [row] = await sql<SavedStackTemplate[]>`
    INSERT INTO app_platform.infrastructure_stack_templates (tenant_id, environment_id, stack_key, revision, template_body)
    SELECT ${scope.tenant_id}::uuid, ${scope.environment_id}::uuid, ${stackKey}, ${expected + 1}, ${save.content}
    WHERE ${expected}::integer = COALESCE((
      SELECT revision FROM app_platform.infrastructure_stack_templates
      WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND stack_key = ${stackKey}
      ORDER BY revision DESC LIMIT 1
    ), 0)
    ON CONFLICT (tenant_id, environment_id, stack_key, revision) DO NOTHING
    RETURNING revision, template_body AS content
  `;
  if (!row) throw new NodeEditorConflict();
  return row;
}
