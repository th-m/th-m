import type postgres from "postgres";
import type { PromotionHistory, PromotionResult } from "../promotion-data.ts";
import { parseStoredDraft } from "./graph-drafts.ts";
import type { DraftScope } from "./graph-drafts.ts";

type DraftRow = { revision: number; format_version: number; document: unknown };
type PromotionRow = { source_revision: number; promoted_at: Date; format_version: number; document: unknown };

export class PromotionConflict extends Error {}
export class PromotionNotFound extends Error {}
export class InvalidPromotionDraft extends Error {}

export async function loadPromotions(sql: postgres.Sql, scope: DraftScope, revision?: number): Promise<PromotionHistory> {
  const rows = await sql<PromotionRow[]>`
    SELECT source_revision, promoted_at, format_version,
           CASE WHEN source_revision = COALESCE(${revision ?? null}::integer, max(source_revision) OVER ())
                THEN document END AS document
    FROM app_platform.environment_graph_promotions
    WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
    ORDER BY source_revision DESC
  `;
  const selected = revision === undefined ? rows[0] : rows.find((row) => row.source_revision === revision);
  if (revision !== undefined && !selected) throw new PromotionNotFound();
  const summary = (row: PromotionRow) => ({ revision: row.source_revision, promotedAt: row.promoted_at.toISOString() });
  return {
    history: rows.map(summary),
    snapshot: selected
      ? { ...summary(selected), document: parseStoredDraft(selected.format_version, selected.document) }
      : null,
  };
}

export function promoteGraphDraft(sql: postgres.Sql, scope: DraftScope, revision: number): Promise<PromotionResult> {
  return sql.begin(async (transaction) => {
    // Use the same row that Save updates to order Save and Promote for this environment.
    const [draft] = await transaction<DraftRow[]>`
      SELECT revision, format_version, document
      FROM app_platform.environment_graph_drafts
      WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
      FOR UPDATE
    `;
    const [history] = await transaction<{ intended: number | null; already_promoted: boolean }[]>`
      SELECT max(source_revision) AS intended,
             coalesce(bool_or(source_revision = ${revision}), false) AS already_promoted
      FROM app_platform.environment_graph_promotions
      WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
    `;
    if (history.already_promoted && history.intended !== null) {
      return { promotedRevision: revision, intendedRevision: history.intended };
    }
    if (draft?.revision !== revision || (history.intended !== null && revision <= history.intended)) {
      throw new PromotionConflict();
    }
    try {
      parseStoredDraft(draft.format_version, draft.document);
    } catch {
      throw new InvalidPromotionDraft();
    }
    const [inserted] = await transaction<{ source_revision: number }[]>`
      INSERT INTO app_platform.environment_graph_promotions
        (tenant_id, environment_id, source_revision, format_version, document)
      SELECT tenant_id, environment_id, revision, format_version, document
      FROM app_platform.environment_graph_drafts
      WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND revision = ${revision}
      RETURNING source_revision
    `;
    if (!inserted) throw new PromotionConflict();
    return { promotedRevision: inserted.source_revision, intendedRevision: inserted.source_revision };
  });
}
