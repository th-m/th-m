import type { ErdDocument, ErdTable } from "./erd-data";
import type { ConnectionRow } from "./graph-chrome";

export function tableConnections(table: ErdTable, document: ErdDocument): ConnectionRow[] {
  const fields = new Map(document.tables.flatMap((owner) => owner.fields.map((field) => [field.id, { owner, field }] as const)));
  return document.foreignKeys.flatMap((edge) => {
    const source = fields.get(edge.sourceField);
    const target = fields.get(edge.targetField);
    if (!source || !target) return [];
    const other = source.owner.id === table.id ? target : target.owner.id === table.id ? source : undefined;
    return other ? [{ key: edge.id, id: other.owner.id, name: other.owner.name,
      type: `${source.field.name} → ${target.field.name}`, tone: "database" }] : [];
  });
}
