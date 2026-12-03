import type postgres from "postgres";
import { parseOntology } from "../ontology-data.ts";
import type { OntologySave, ProjectOntology, SavedOntology } from "../ontology-data.ts";

type Scope = { tenant_id: string; project_id: string };
export class OntologyConflict extends Error {}

export async function loadOntology(sql: postgres.Sql, scope: Scope): Promise<ProjectOntology | null> {
  const [row] = await sql<ProjectOntology[]>`
    SELECT model.id, model.name, model.revision, model.document, project.display_name AS "projectName"
    FROM app_platform.ontology_models AS model
    JOIN app_platform.projects AS project ON (project.tenant_id, project.id) = (model.tenant_id, model.project_id)
    WHERE model.tenant_id = ${scope.tenant_id} AND model.project_id = ${scope.project_id}
  `;
  if (!row) return null;
  const document = parseOntology(row.document);
  if (!document) throw new Error("Invalid saved project Ontology.");
  return { ...row, document };
}

export async function saveOntology(sql: postgres.Sql, scope: Scope, save: OntologySave): Promise<ProjectOntology> {
  if (save.expectedRevision === null) throw new OntologyConflict();
  const revision = save.expectedRevision;
  return sql.begin(async (tx) => {
    const [row] = await tx<Pick<SavedOntology, "id" | "name" | "revision">[]>`
      UPDATE app_platform.ontology_models SET name = ${save.name}, revision = revision + 1,
          document = ${JSON.stringify(save.document)}::text::jsonb
      WHERE tenant_id = ${scope.tenant_id} AND project_id = ${scope.project_id}
          AND id = ${save.id} AND revision = ${revision}
      RETURNING id, name, revision
    `;
    if (!row) throw new OntologyConflict();

    const [project] = save.projectName === undefined
      ? await tx<{ display_name: string }[]>`
          SELECT display_name FROM app_platform.projects WHERE tenant_id = ${scope.tenant_id} AND id = ${scope.project_id}
        `
      : await tx<{ display_name: string }[]>`
          UPDATE app_platform.projects SET display_name = ${save.projectName}
          WHERE tenant_id = ${scope.tenant_id} AND id = ${scope.project_id}
          RETURNING display_name
        `;
    if (!project) throw new OntologyConflict();
    return { ...row, document: save.document, projectName: project.display_name };
  });
}
