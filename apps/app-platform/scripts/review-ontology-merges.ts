import { readFileSync } from "node:fs";
import { isDraftRevision, isId, isRecord } from "../src/draft-data";
import { parseOntology, parseOntologySave } from "../src/ontology-data";
import type { OntologyDocument, OntologyEntity, SavedOntology } from "../src/ontology-data";

type MergeInput = { tenantId: string; projectId: string; sources: SavedOntology[] };
type Result = Omit<SavedOntology, "revision">;
type Review = MergeInput & { result: Result };

function readSources(value: unknown): MergeInput {
  if (!isRecord(value, ["tenantId", "projectId", "sources"]) || !isId(value.tenantId) || !isId(value.projectId)
    || !Array.isArray(value.sources) || value.sources.length < 2) {
    throw new Error("Expected a tenant ID, project ID, and at least two saved Ontologies.");
  }
  const sources = value.sources.map((source: unknown) => {
    if (!isRecord(source, ["id", "name", "revision", "document"]) || !isDraftRevision(source.revision)
      || !parseOntologySave({ id: source.id, name: source.name, expectedRevision: source.revision, document: source.document })) {
      throw new Error(`A saved Ontology for project ${value.projectId} is invalid.`);
    }
    return source as SavedOntology;
  }).sort((left, right) => left.id.localeCompare(right.id));
  if (new Set(sources.map(({ id }) => id)).size !== sources.length) {
    throw new Error(`Duplicate Ontology IDs for project ${value.projectId}.`);
  }
  return { tenantId: value.tenantId, projectId: value.projectId, sources };
}

const byName = (value: { name: string }) => value.name.trim().toLowerCase();

function definitions(entity: OntologyEntity) {
  return entity.attributes.map((attribute) =>
    [byName(attribute), attribute.type, attribute.key, attribute.required]).sort(([a], [b]) => String(a).localeCompare(String(b)));
}

export function proposeMerge(input: MergeInput) {
  const entities = new Map<string, OntologyEntity>();
  const relationships = new Map<string, OntologyDocument["relationships"][number]>();
  const conflicts = new Set<string>();
  for (const { name, document } of input.sources) {
    const remapped = new Map<string, string>();
    for (const entity of document.entities) {
      const existing = entities.get(byName(entity));
      if (!existing) {
        entities.set(byName(entity), entity);
        for (const { id } of entity.attributes) remapped.set(id, id);
      } else if (JSON.stringify(definitions(entity)) === JSON.stringify(definitions(existing))) {
        const targetFields = new Map(existing.attributes.map((attribute) => [byName(attribute), attribute.id]));
        for (const attribute of entity.attributes) remapped.set(attribute.id, targetFields.get(byName(attribute))!);
      } else {
        conflicts.add(`Review incompatible definitions for "${entity.name}" from "${name}".`);
      }
    }
    for (const relationship of document.relationships) {
      const source = remapped.get(relationship.source);
      const target = remapped.get(relationship.target);
      if (!source || !target) {
        conflicts.add(`Review "${relationship.name}" from "${name}" after resolving its attributes.`);
        continue;
      }
      const key = `${source}:${target}`;
      const existing = relationships.get(key);
      if (!existing) relationships.set(key, { ...relationship, source, target });
      else if (byName(existing) !== byName(relationship)) {
        conflicts.add(`Review conflicting names "${existing.name}" and "${relationship.name}" for the same relationship.`);
      }
    }
  }
  const [base] = input.sources;
  const document = {
    description: [...new Set(input.sources.map(({ document }) => document.description).filter(Boolean))].join("\n\n"),
    entities: [...entities.values()],
    relationships: [...relationships.values()],
  };
  if (!parseOntology(document)) conflicts.add("The combined document has overlapping IDs or exceeds a supported Ontology limit.");
  return {
    ...input,
    result: conflicts.size ? null : { id: base.id, name: base.name, document },
    conflicts: [...conflicts],
  };
}

export function readApprovedReview(value: unknown): Review {
  if (!isRecord(value, ["tenantId", "projectId", "sources", "result"])
    || !isRecord(value.result, ["id", "name", "document"])) throw new Error("Expected an approved review with a result.");
  const input = readSources({ tenantId: value.tenantId, projectId: value.projectId, sources: value.sources });
  const result = parseOntologySave({ ...value.result, expectedRevision: null });
  if (!result || !input.sources.some(({ id }) => id === result.id)) {
    throw new Error(`Project ${input.projectId} needs a valid Ontology result that uses a source ID.`);
  }
  return { ...input, result: { id: result.id, name: result.name, document: result.document } };
}

export function mergePrelude(reviews: Review[]) {
  const scopes = reviews.map(({ tenantId, projectId }) => `${tenantId}:${projectId}`);
  if (new Set(scopes).size !== scopes.length) throw new Error("A project has more than one approved merge.");
  const encoded = Buffer.from(JSON.stringify(reviews)).toString("base64");
  return `SELECT set_config('app_platform.reviewed_ontology_merges', convert_from(decode('${encoded}', 'base64'), 'UTF8'), true) IS NOT NULL AS loaded;\n`;
}

if (import.meta.main) {
  const [mode, path, extra] = process.argv.slice(2);
  if ((mode !== "propose" && mode !== "approve") || !path || extra) {
    throw new Error("Usage: bun scripts/review-ontology-merges.ts propose|approve <review.json>");
  }
  const input: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(input)) throw new Error("Expected a JSON array of project scopes.");
  if (mode === "propose") process.stdout.write(JSON.stringify(input.map((item) => proposeMerge(readSources(item))), null, 2) + "\n");
  else process.stdout.write(mergePrelude(input.map(readApprovedReview)));
}
