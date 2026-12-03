import type postgres from "postgres";
import { parseOntology } from "../ontology-data.ts";
import type { OntologySave, OntologySummary, SavedOntology } from "../ontology-data.ts";

type Scope = { tenant_id: string; app_id: string };
export class OntologyConflict extends Error {}

export function listOntology(sql: postgres.Sql, scope: Scope) {
  return sql<OntologySummary[]>`
    SELECT id, name, revision FROM app_platform.ontology_models
    WHERE tenant_id = ${scope.tenant_id} AND app_id = ${scope.app_id}
    ORDER BY lower(name), id
  `;
}

export async function loadOntology(sql: postgres.Sql, scope: Scope, id: string): Promise<SavedOntology | null> {
  const [row] = await sql<(OntologySummary & { document: unknown })[]>`
    SELECT id, name, revision, document FROM app_platform.ontology_models
    WHERE tenant_id = ${scope.tenant_id} AND app_id = ${scope.app_id} AND id = ${id}
  `;
  if (!row) return null;
  const document = parseOntology(row.document);
  if (!document) throw new Error("Invalid saved ontology model.");
  return { ...row, document };
}

export async function saveOntology(sql: postgres.Sql, scope: Scope, save: OntologySave): Promise<SavedOntology> {
  const document = JSON.stringify(save.document);
  const [row] = save.expectedRevision === null
    ? await sql<OntologySummary[]>`
        INSERT INTO app_platform.ontology_models (tenant_id, app_id, id, name, document)
        VALUES (${scope.tenant_id}, ${scope.app_id}, ${save.id}, ${save.name}, ${document}::text::jsonb)
        ON CONFLICT (tenant_id, app_id, id) DO NOTHING
        RETURNING id, name, revision
      `
    : await sql<OntologySummary[]>`
        UPDATE app_platform.ontology_models SET name = ${save.name}, revision = revision + 1, document = ${document}::text::jsonb
        WHERE tenant_id = ${scope.tenant_id} AND app_id = ${scope.app_id} AND id = ${save.id} AND revision = ${save.expectedRevision}
        RETURNING id, name, revision
      `;
  if (!row) throw new OntologyConflict();
  return { ...row, document: save.document };
}
