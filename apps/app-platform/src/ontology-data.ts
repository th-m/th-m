import { isDraftLabel, isDraftRevision, isId, isRecord } from "./draft-data.ts";
import { erdLimits, parseErd } from "./erd-data.ts";
import type { ErdDocument, ErdField } from "./erd-data.ts";
import { isOutlineId } from "./table-icon-search.ts";

export const ontologyTypes = {
  identifier: "uuid", string: "text", integer: "integer", "large integer": "bigint", decimal: "numeric",
  boolean: "boolean", date: "date", "date and time": "timestamp", "structured data": "jsonb",
} as const satisfies Record<string, ErdField["type"]>;
export const ontologyKeys = ["none", "identity", "unique"] as const;
export const ontologyDescriptionLimit = 600;
export const entityDescriptionLimit = 240;
export const ontologyReferenceLimit = 8;
export const ontologyReferenceNoteLimit = 240;
export const ontologyReferenceUrlLimit = 512;

export type OntologyAttribute = {
  id: string;
  name: string;
  type: keyof typeof ontologyTypes;
  key: typeof ontologyKeys[number];
  required: boolean;
};
export type OntologyReference = { id: string; title: string; url: string; note: string };
export type OntologyEntity = {
  id: string;
  name: string;
  attributes: OntologyAttribute[];
  description?: string;
  references?: OntologyReference[];
  iconId?: string;
  color?: string;
};
export type OntologyRelationship = { id: string; name: string; source: string; target: string };
export type OntologyDocument = { description: string; entities: OntologyEntity[]; relationships: OntologyRelationship[] };
export type SavedOntology = { id: string; name: string; revision: number; document: OntologyDocument };
export type ProjectOntology = SavedOntology & { projectName: string };
export type OntologySave = Omit<SavedOntology, "revision"> & { expectedRevision: number | null; projectName?: string };
export type OntologyScope = { tenant: string; project: string };

export function ontologyEndpoint(scope: OntologyScope) {
  return "/api/ontology?" + new URLSearchParams(scope);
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

function isText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit && !value.includes("\u0000");
}

export function isReferenceUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > ontologyReferenceUrlLimit || !/^https?:\/\//i.test(value)
    || /[\u0000-\u0020\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isReference(value: unknown): value is OntologyReference {
  return isRecord(value, ["id", "title", "url", "note"]) && isId(value.id) && isDraftLabel(value.title)
    && isReferenceUrl(value.url) && isText(value.note, ontologyReferenceNoteLimit) && !!value.note.trim();
}

export function isEntityColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function isEntity(value: unknown): value is OntologyEntity {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const { id, name, attributes, description, references, iconId, color, ...extra } = value as Record<string, unknown>;
  return Object.keys(extra).length === 0 && isId(id) && isDraftLabel(name)
    && Array.isArray(attributes) && attributes.length <= erdLimits.fieldsPerTable && attributes.every(isAttribute)
    && (description === undefined || isText(description, entityDescriptionLimit))
    && (iconId === undefined || isOutlineId(iconId))
    && (color === undefined || isEntityColor(color))
    && (references === undefined || (Array.isArray(references) && references.length <= ontologyReferenceLimit
      && references.every(isReference) && new Set(references.map(({ id }) => id)).size === references.length));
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
  const fields = ["id", "name", "expectedRevision", "document"];
  if (!(isRecord(value, fields) || isRecord(value, [...fields, "projectName"]))
    || !isId(value.id) || !isDraftLabel(value.name)
    || (value.expectedRevision !== null && !isDraftRevision(value.expectedRevision))
    || (value.projectName !== undefined && !isDraftLabel(value.projectName))) return null;
  const document = parseOntology(value.document);
  return document && {
    id: value.id, name: value.name.trim(), expectedRevision: value.expectedRevision, document,
    ...(value.projectName !== undefined && { projectName: value.projectName.trim() }),
  };
}
