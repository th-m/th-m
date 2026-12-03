import { isDraftLabel, isDraftRevision, isId, isRecord } from "./draft-data.ts";
import { erdLimits, parseErd } from "./erd-data.ts";
import type { ErdDocument, ErdField } from "./erd-data.ts";

export const ontologyTypes = {
  identifier: "uuid", string: "text", integer: "integer", "large integer": "bigint", decimal: "numeric",
  boolean: "boolean", date: "date", "date and time": "timestamp", "structured data": "jsonb",
} as const satisfies Record<string, ErdField["type"]>;
export const ontologyKeys = ["none", "identity", "unique"] as const;
export const ontologyDescriptionLimit = 600;

export type OntologyAttribute = {
  id: string;
  name: string;
  type: keyof typeof ontologyTypes;
  key: typeof ontologyKeys[number];
  required: boolean;
};
export type OntologyEntity = { id: string; name: string; attributes: OntologyAttribute[] };
export type OntologyRelationship = { id: string; name: string; source: string; target: string };
export type OntologyDocument = { description: string; entities: OntologyEntity[]; relationships: OntologyRelationship[] };
export type OntologySummary = { id: string; name: string; revision: number };
export type SavedOntology = OntologySummary & { document: OntologyDocument };
export type OntologySave = Omit<SavedOntology, "revision"> & { expectedRevision: number | null };
export type OntologyScope = { tenant: string; app: string };

export function ontologyEndpoint(scope: OntologyScope, id?: string) {
  return "/api/ontology?" + new URLSearchParams(id ? { ...scope, model: id } : scope);
}

export function ontologyToErd(document: OntologyDocument): ErdDocument {
  return {
    tables: document.entities.map(({ id, name, attributes }) => ({
      id, name, x: 0, y: 0, fields: attributes.map(({ id, name, key, type, required }) => ({
        id, name, type: ontologyTypes[type], key: key === "identity" ? "primary" : key, nullable: !required,
      })),
    })),
    foreignKeys: document.relationships.map(({ id, source, target }) => ({ id, sourceField: source, targetField: target })),
  };
}

export function ontologyFromErd(document: ErdDocument): OntologyDocument {
  const logicalType = new Map(Object.entries(ontologyTypes).map(([logical, physical]) =>
    [physical, logical as OntologyAttribute["type"]]));
  return {
    description: "",
    entities: document.tables.map(({ id, name, fields }) => ({
      id, name, attributes: fields.map(({ id, name, type, key, nullable }) => ({
        id, name, type: logicalType.get(type)!, key: key === "primary" ? "identity" : key, required: !nullable,
      })),
    })),
    relationships: document.foreignKeys.map(({ id, sourceField, targetField }) => ({
      id, name: "References", source: sourceField, target: targetField,
    })),
  };
}

function isAttribute(value: unknown): value is OntologyAttribute {
  return isRecord(value, ["id", "name", "type", "key", "required"]) && isId(value.id) && isDraftLabel(value.name)
    && typeof value.type === "string" && Object.hasOwn(ontologyTypes, value.type)
    && ontologyKeys.some((key) => key === value.key) && typeof value.required === "boolean";
}

function isEntity(value: unknown): value is OntologyEntity {
  return isRecord(value, ["id", "name", "attributes"]) && isId(value.id) && isDraftLabel(value.name)
    && Array.isArray(value.attributes) && value.attributes.length <= erdLimits.fieldsPerTable && value.attributes.every(isAttribute);
}

function isRelationship(value: unknown): value is OntologyRelationship {
  return isRecord(value, ["id", "name", "source", "target"]) && isId(value.id) && isDraftLabel(value.name)
    && isId(value.source) && isId(value.target);
}

export function parseOntology(value: unknown): OntologyDocument | null {
  if (!isRecord(value, ["description", "entities", "relationships"])
    || typeof value.description !== "string" || value.description.length > ontologyDescriptionLimit || value.description.includes("\u0000")
    || !Array.isArray(value.entities) || value.entities.length === 0 || value.entities.length > erdLimits.tables
    || !value.entities.every(isEntity) || !Array.isArray(value.relationships)
    || value.relationships.length > erdLimits.foreignKeys || !value.relationships.every(isRelationship)) return null;
  const document = { description: value.description, entities: value.entities, relationships: value.relationships };
  return parseErd(ontologyToErd(document)) ? document : null;
}

export function parseOntologySave(value: unknown): OntologySave | null {
  if (!isRecord(value, ["id", "name", "expectedRevision", "document"]) || !isId(value.id) || !isDraftLabel(value.name)
    || (value.expectedRevision !== null && !isDraftRevision(value.expectedRevision))) return null;
  const document = parseOntology(value.document);
  return document && { id: value.id, name: value.name.trim(), expectedRevision: value.expectedRevision, document };
}
