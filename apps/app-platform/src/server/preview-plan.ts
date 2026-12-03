import { Buffer } from "node:buffer";
import type { ErdDocument, ErdField, ErdTable } from "../erd-data.ts";
import type { PreviewChange } from "../preview-data.ts";

export const emptySchema: ErdDocument = { tables: [], foreignKeys: [] };
export const managedSchema = "app_preview";
const identifier = (name: string) => '"' + name.replaceAll('"', '""') + '"';
const qualified = (name: string) => identifier(managedSchema) + "." + identifier(name);
const types: Record<ErdField["type"], string> = {
  uuid: "uuid", text: "text", integer: "integer", bigint: "bigint", numeric: "numeric",
  boolean: "boolean", date: "date", timestamp: "timestamp without time zone", jsonb: "jsonb",
};
const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((item) => [item.id, item] as const));
const validName = (name: string) => !!name && !name.includes("\0") && Buffer.byteLength(name, "utf8") <= 63;
const column = (field: ErdField) => [
  identifier(field.name), types[field.type], !field.nullable ? "NOT NULL" : "",
  field.key === "primary" ? "PRIMARY KEY" : field.key === "unique" ? "UNIQUE" : "",
].filter(Boolean).join(" ");

export function previewPlan(baseline: ErdDocument, next: ErdDocument) {
  const blocked: string[] = [];
  const changes: PreviewChange[] = [];
  const oldTables = byId(baseline.tables);
  const tables = byId(next.tables);
  const oldEdges = byId(baseline.foreignKeys);
  const edges = byId(next.foreignKeys);
  const fields = new Map<string, { table: ErdTable; field: ErdField }>();

  for (const table of baseline.tables) {
    if (!tables.has(table.id)) blocked.push("Remove table " + table.name);
  }
  for (const table of next.tables) {
    if (!validName(table.name)) blocked.push("Invalid PostgreSQL table name: " + table.name);
    for (const field of table.fields) {
      if (!validName(field.name)) blocked.push("Invalid PostgreSQL column name: " + table.name + "." + field.name);
      fields.set(field.id, { table, field });
    }
    const old = oldTables.get(table.id);
    if (!old) {
      changes.push({ description: "Create table " + table.name, sql: "CREATE TABLE " + qualified(table.name)
        + " (" + table.fields.map(column).join(", ") + ")" });
      continue;
    }
    if (old.name !== table.name) blocked.push("Rename table " + old.name + " to " + table.name);
    const previous = byId(old.fields);
    const current = byId(table.fields);
    for (const field of old.fields) {
      const saved = current.get(field.id);
      const name = old.name + "." + field.name;
      if (!saved) blocked.push("Remove column " + name);
      else if (saved.name !== field.name || saved.type !== field.type || saved.key !== field.key || saved.nullable !== field.nullable) {
        blocked.push("Change existing column " + name);
      }
    }
    for (const field of table.fields) {
      if (previous.has(field.id)) continue;
      const name = table.name + "." + field.name;
      if (!field.nullable || field.key !== "none") blocked.push("Add a required or constrained column " + name);
      else changes.push({ description: "Add nullable " + field.type + " column " + name,
        sql: "ALTER TABLE " + qualified(table.name) + " ADD COLUMN " + column(field) });
    }
  }
  for (const edge of baseline.foreignKeys) {
    const saved = edges.get(edge.id);
    if (!saved || saved.sourceField !== edge.sourceField || saved.targetField !== edge.targetField) {
      const source = baseline.tables.find((table) => table.fields.some((field) => field.id === edge.sourceField));
      blocked.push("Remove or change a foreign key on " + (source?.name ?? "an existing table"));
    }
  }
  for (const edge of next.foreignKeys) {
    if (oldEdges.has(edge.id)) continue;
    const source = fields.get(edge.sourceField);
    const target = fields.get(edge.targetField);
    if (!source || !target || oldTables.has(source.table.id)) {
      blocked.push("Add a foreign key on " + (source?.table.name ?? "an existing table"));
      continue;
    }
    changes.push({ description: source.table.name + "." + source.field.name + " references " + target.table.name + "." + target.field.name,
      sql: "ALTER TABLE " + qualified(source.table.name) + " ADD FOREIGN KEY ("
        + identifier(source.field.name) + ") REFERENCES " + qualified(target.table.name) + " (" + identifier(target.field.name) + ")" });
  }
  return { blocked, changes: blocked.length ? [] : changes };
}
