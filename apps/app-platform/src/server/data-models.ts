import type postgres from "postgres";
import { databaseDraftType } from "../draft-catalog.ts";
import { erdFormat, parseErd } from "../erd-data.ts";
import type { DataLinkSave, DataLinkState, ErdSave, SavedErd } from "../erd-data.ts";
import { parseStoredDraft } from "./graph-drafts.ts";
import type { DraftScope } from "./graph-drafts.ts";

type AppScope = { tenant_id: string; project_id: string };
type ModelRow = { revision: number; format_version: number; document: unknown };
type DraftRow = { format_version: number; document: unknown };

export class ModelConflict extends Error {}
export class DataLinkConflict extends Error {}
export class DatabaseChoiceUnavailable extends Error {}

export async function loadErd(sql: postgres.Sql, scope: AppScope): Promise<SavedErd | null> {
  const [row] = await sql<ModelRow[]>`
    SELECT revision, format_version, document
    FROM app_platform.project_data_models
    WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id}
  `;
  if (!row) return null;
  const document = row.format_version === erdFormat && parseErd(row.document);
  if (!document) throw new Error("Unsupported ERD format or document.");
  return { revision: row.revision, document };
}

export async function saveErd(sql: postgres.Sql, scope: AppScope, save: ErdSave): Promise<SavedErd> {
  const document = JSON.stringify(save.document);
  const [row] = save.expectedRevision === null
    ? await sql<{ revision: number }[]>`
        INSERT INTO app_platform.project_data_models (tenant_id, project_id, document)
        VALUES (${scope.tenant_id}, ${scope.project_id}, ${document}::text::jsonb)
        ON CONFLICT (tenant_id, project_id) DO NOTHING
        RETURNING revision
      `
    : await sql<{ revision: number }[]>`
        UPDATE app_platform.project_data_models
        SET revision = revision + 1, document = ${document}::text::jsonb
        WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id}
          AND revision = ${save.expectedRevision} AND format_version = ${erdFormat}
        RETURNING revision
      `;
  if (!row) throw new ModelConflict();
  return { revision: row.revision, document: save.document };
}

function databaseChoices(draft?: DraftRow) {
  return draft ? parseStoredDraft(draft.format_version, draft.document).nodes
    .filter((node) => node.type === databaseDraftType)
    .map(({ id, label }) => ({ id, label })) : [];
}

export async function loadDataLink(sql: postgres.ISql, scope: DraftScope): Promise<DataLinkState> {
  const [row] = await sql<{
    revision: number | null; node_id: string | null; node_label: string | null;
    format_version: number | null; document: unknown;
  }[]>`
    SELECT link.revision, link.node_id, link.node_label, draft.format_version, draft.document
    FROM (VALUES (${scope.tenant_id}::uuid, ${scope.environment_id}::uuid)) AS env(tenant_id, environment_id)
    LEFT JOIN app_platform.environment_data_links AS link USING (tenant_id, environment_id)
    LEFT JOIN app_platform.environment_graph_drafts AS draft USING (tenant_id, environment_id)
  `;
  const choices = databaseChoices(row.format_version === null ? undefined : {
    format_version: row.format_version, document: row.document,
  });
  const current = choices.find(({ id }) => id === row.node_id);
  const link = row.node_id && row.node_label
    ? { id: row.node_id, label: current?.label ?? row.node_label, missing: !current }
    : null;
  return { revision: row.revision, choices, link };
}

export function saveDataLink(sql: postgres.Sql, scope: DraftScope, save: DataLinkSave): Promise<DataLinkState> {
  return sql.begin(async (transaction) => {
    let label: string | null = null;
    if (save.nodeId !== null) {
      // Serialize attaching a block with saves to the Infrastructure draft that owns it.
      const [draft] = await transaction<DraftRow[]>`
        SELECT format_version, document
        FROM app_platform.environment_graph_drafts
        WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
        FOR UPDATE
      `;
      const choice = databaseChoices(draft).find(({ id }) => id === save.nodeId);
      if (!choice) throw new DatabaseChoiceUnavailable();
      label = choice.label;
    }
    const [row] = save.expectedRevision === null
      ? await transaction<{ revision: number }[]>`
          INSERT INTO app_platform.environment_data_links (tenant_id, environment_id, node_id, node_label)
          VALUES (${scope.tenant_id}, ${scope.environment_id}, ${save.nodeId}, ${label})
          ON CONFLICT (tenant_id, environment_id) DO NOTHING
          RETURNING revision
        `
      : await transaction<{ revision: number }[]>`
          UPDATE app_platform.environment_data_links
          SET revision = revision + 1, node_id = ${save.nodeId}, node_label = ${label}
          WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
            AND revision = ${save.expectedRevision}
          RETURNING revision
        `;
    if (!row) throw new DataLinkConflict();
    return loadDataLink(transaction, scope);
  });
}
