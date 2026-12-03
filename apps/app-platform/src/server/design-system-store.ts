import type postgres from "postgres";
import { parseDesignSystemDocument } from "../design-system/document.ts";
import type { DesignSystemRevision } from "../design-system/document.ts";

type Scope = { tenant_id: string; project_id: string };
type RevisionRow = { revision: number; document: unknown };
type DesignSystemSave = { expectedRevision: number | null; document: DesignSystemRevision["document"] };

export class DesignSystemConflict extends Error {
  constructor() {
    super("A newer Design System revision is saved. Reload it before saving again.");
  }
}

function loadDesignSystemRevision(sql: postgres.ISql, scope: Scope, revision: number) {
  return sql<RevisionRow[]>`
    SELECT revision, document FROM app_platform.design_system_revisions
    WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id} AND revision = ${revision}
  `;
}

export async function hasDesignSystemRevision(sql: postgres.ISql, scope: Scope, revision: number) {
  const [row] = await sql`
    SELECT 1 FROM app_platform.design_system_revisions
    WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id} AND revision = ${revision}
  `;
  return !!row;
}

export async function readDesignSystem(sql: postgres.Sql, scope: Scope, requestedRevision?: number) {
  return sql.begin("isolation level repeatable read read only", async (tx) => {
    const rows = await tx<{ revision: number }[]>`
      SELECT revision FROM app_platform.design_system_revisions
      WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id}
      ORDER BY revision DESC
    `;
    const revisions = rows.map(({ revision }) => revision);
    const revision = requestedRevision ?? revisions[0];
    if (revision === undefined || !revisions.includes(revision)) return { current: null, revisions };
    const [row] = await loadDesignSystemRevision(tx, scope, revision);
    const document = parseDesignSystemDocument(row?.document);
    if (!document) throw new Error("Invalid saved Design System document.");
    return { current: { revision, document }, revisions };
  });
}

export async function saveDesignSystem(sql: postgres.Sql, scope: Scope, save: DesignSystemSave): Promise<DesignSystemRevision> {
  const expected = save.expectedRevision ?? 0;
  const [row] = await sql<{ revision: number }[]>`
    INSERT INTO app_platform.design_system_revisions (tenant_id, project_id, revision, document)
    SELECT ${scope.tenant_id}::uuid, ${scope.project_id}::uuid, ${expected + 1}::integer, ${JSON.stringify(save.document)}::text::jsonb
    WHERE ${expected}::integer = coalesce((
        SELECT revision FROM app_platform.design_system_revisions
        WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id}
        ORDER BY revision DESC LIMIT 1
    ), 0)
    ON CONFLICT (tenant_id, project_id, revision) DO NOTHING
    RETURNING revision
  `;
  if (!row) throw new DesignSystemConflict();
  return { revision: row.revision, document: save.document };
}
