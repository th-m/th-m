import type postgres from "postgres";
import { draftFormatVersion, parseDraft } from "../draft-data.ts";
import type { DraftSave, SavedDraft } from "../draft-data.ts";

export type DraftScope = { tenant_id: string; environment_id: string };
type DraftRow = { revision: number; format_version: number; document: unknown };

export class DraftConflict extends Error {}

export function parseStoredDraft(format: number, document: unknown) {
  const parsed = format === draftFormatVersion && parseDraft(document);
  if (!parsed) throw new Error("Unsupported graph draft format or document.");
  return parsed;
}

export async function loadGraphDraft(sql: postgres.ISql, scope: DraftScope): Promise<SavedDraft | null> {
  const [row] = await sql<DraftRow[]>`
    SELECT revision, format_version, document
    FROM app_platform.environment_graph_drafts
    WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
  `;
  if (!row) return null;
  return { revision: row.revision, document: parseStoredDraft(row.format_version, row.document) };
}

export async function lockGraphDraft(sql: postgres.TransactionSql, scope: DraftScope): Promise<void> {
  // Both topology and node writes take this lock, including before the first draft is created.
  await sql`SELECT pg_advisory_xact_lock(hashtextextended('app-platform-draft:' || ${scope.environment_id}::text, 0))`;
}

export async function saveGraphDraft(sql: postgres.Sql, scope: DraftScope, save: DraftSave): Promise<SavedDraft> {
  return sql.begin(async (tx) => {
    await lockGraphDraft(tx, scope);
    return saveDraftDocument(tx, scope, save);
  });
}

async function saveDraftDocument(sql: postgres.TransactionSql, scope: DraftScope, save: DraftSave): Promise<SavedDraft> {
  const document = JSON.stringify(save.document);
  const [row] = save.expectedRevision === null
    ? await sql<{ revision: number }[]>`
        INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
        VALUES (${scope.tenant_id}, ${scope.environment_id}, ${document}::text::jsonb)
        ON CONFLICT (tenant_id, environment_id) DO NOTHING
        RETURNING revision
      `
    : await sql<{ revision: number }[]>`
        UPDATE app_platform.environment_graph_drafts
        SET document = ${document}::text::jsonb, revision = revision + 1
        WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
          AND revision = ${save.expectedRevision} AND format_version = ${draftFormatVersion}
        RETURNING revision
      `;
  if (!row) throw new DraftConflict();
  return { revision: row.revision, document: save.document };
}
