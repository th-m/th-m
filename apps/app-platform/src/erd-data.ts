import { isDraftLabel, isDraftRevision, isId, isRecord, maxDraftCoordinate } from "./draft-data.ts";
import { isOutlineId } from "./table-icon-search.ts";

export const erdFormat = 1;
export const fieldTypes = ["uuid", "text", "integer", "bigint", "numeric", "boolean", "date", "timestamp", "jsonb"] as const;
export const fieldKeys = ["none", "primary", "unique"] as const;
export const erdLimits = { tables: 64, fieldsPerTable: 48, foreignKeys: 256 };

export interface ErdField {
  id: string;
  name: string;
  type: typeof fieldTypes[number];
  key: typeof fieldKeys[number];
  nullable: boolean;
}

export interface ErdTable {
  id: string;
  name: string;
  x: number;
  y: number;
  fields: ErdField[];
  iconId?: string;
}

export interface ForeignKey {
  id: string;
  sourceField: string;
  targetField: string;
}

export interface ErdDocument {
  tables: ErdTable[];
  foreignKeys: ForeignKey[];
}

export interface SavedErd {
  revision: number;
  document: ErdDocument;
}

export type ErdSave = { expectedRevision: number | null; document: ErdDocument };
export type DataLinkSave = { expectedRevision: number | null; nodeId: string | null };
export type DatabaseChoice = { id: string; label: string };
export interface DataLinkState {
  revision: number | null;
  link: (DatabaseChoice & { missing: boolean }) | null;
  choices: DatabaseChoice[];
}

function validField(value: unknown): value is ErdField {
  return isRecord(value, ["id", "name", "type", "key", "nullable"]) && isId(value.id) && isDraftLabel(value.name)
    && fieldTypes.some((type) => type === value.type) && fieldKeys.some((key) => key === value.key)
    && typeof value.nullable === "boolean" && (value.key !== "primary" || !value.nullable);
}

function isCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= maxDraftCoordinate;
}

function validTable(value: unknown): value is ErdTable {
  const keys = ["id", "name", "x", "y", "fields"];
  if (!isRecord(value, keys) && !isRecord(value, [...keys, "iconId"])) return false;
  if (Object.hasOwn(value, "iconId") && !isOutlineId(value.iconId)) return false;
  return isId(value.id) && isDraftLabel(value.name)
    && isCoordinate(value.x) && isCoordinate(value.y)
    && Array.isArray(value.fields) && value.fields.length <= erdLimits.fieldsPerTable && value.fields.every(validField)
    && value.fields.filter((field) => field.key === "primary").length <= 1;
}

export function canReference(source?: ErdField, target?: ErdField): boolean {
  return !!source && !!target && source.id !== target.id && source.type === target.type && target.key !== "none";
}

function uniqueBy<T>(values: T[], key: (value: T) => string) {
  return new Set(values.map(key)).size === values.length;
}

const normalizedName = (value: { name: string }) => value.name.trim().toLowerCase();

export function parseErd(value: unknown): ErdDocument | null {
  if (!isRecord(value, ["tables", "foreignKeys"]) || !Array.isArray(value.tables)
    || value.tables.length > erdLimits.tables || !value.tables.every(validTable)
    || !Array.isArray(value.foreignKeys) || value.foreignKeys.length > erdLimits.foreignKeys) return null;
  const tables = value.tables;
  if (!uniqueBy(tables, (table) => table.id) || !uniqueBy(tables, normalizedName)
    || tables.some((table) => !uniqueBy(table.fields, normalizedName))) return null;
  const fields = tables.flatMap((table) => table.fields);
  if (!uniqueBy(fields, (field) => field.id)) return null;
  const byId = new Map(fields.map((field) => [field.id, field]));
  const foreignKeys: ForeignKey[] = [];
  for (const edge of value.foreignKeys) {
    if (!isRecord(edge, ["id", "sourceField", "targetField"]) || !isId(edge.id)
      || !isId(edge.sourceField) || !isId(edge.targetField)
      || !canReference(byId.get(edge.sourceField), byId.get(edge.targetField))) return null;
    foreignKeys.push({ id: edge.id, sourceField: edge.sourceField, targetField: edge.targetField });
  }
  if (!uniqueBy(foreignKeys, (edge) => edge.id)
    || !uniqueBy(foreignKeys, (edge) => `${edge.sourceField}:${edge.targetField}`)) return null;
  return {
    tables: tables.map(({ id, name, x, y, fields, iconId }) => ({
      id, name, x, y, fields: fields.map(({ id, name, type, key, nullable }) => ({ id, name, type, key, nullable })),
      ...(iconId ? { iconId } : {}),
    })),
    foreignKeys,
  };
}

export function parseErdSave(value: unknown): ErdSave | null {
  if (!isRecord(value, ["expectedRevision", "document"])
    || (value.expectedRevision !== null && !isDraftRevision(value.expectedRevision))) return null;
  const document = parseErd(value.document);
  return document && { expectedRevision: value.expectedRevision, document };
}

export function parseDataLinkSave(value: unknown): DataLinkSave | null {
  if (!isRecord(value, ["expectedRevision", "nodeId"])
    || (value.expectedRevision !== null && !isDraftRevision(value.expectedRevision))
    || (value.nodeId !== null && !isId(value.nodeId))) return null;
  return { expectedRevision: value.expectedRevision, nodeId: value.nodeId };
}
