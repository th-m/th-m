import { parseErd } from "./erd-data";
import type { ErdDocument, ErdTable } from "./erd-data";
import { arrangeErdTables, placeNewTable } from "./erd-layout";
import { ontologyToErd } from "./ontology-data";
import type { OntologyDocument } from "./ontology-data";

export function mergeOntology(current: ErdDocument, ontology: OntologyDocument, heights: ReadonlyMap<string, number>):
  { document: ErdDocument; added: string[] } | { error: string } {
  const source = ontologyToErd(ontology);
  const tables = [...current.tables];
  const added: string[] = [];
  for (const table of source.tables) {
    const sameName = ({ name }: ErdTable) => name.trim().toLowerCase() === table.name.trim().toLowerCase();
    const existing = tables.find((item) => item.id === table.id || sameName(item));
    if (existing) {
      const fields = new Map(existing.fields.map((field) => [field.id, field]));
      const matches = existing.id === table.id && sameName(existing) && table.fields.every((field) => {
        const other = fields.get(field.id);
        return other?.name === field.name && other.type === field.type && other.key === field.key && other.nullable === field.nullable;
      });
      if (!matches) return { error: `The model conflicts with table “${existing.name}”. Resolve the overlap before importing.` };
    } else {
      tables.push({ ...table, ...placeNewTable(tables, heights, table.fields.length) });
      added.push(table.id);
    }
  }
  const foreignKeys = [...current.foreignKeys];
  for (const key of source.foreignKeys) {
    if (!foreignKeys.some(({ sourceField, targetField }) => sourceField === key.sourceField && targetField === key.targetField)) {
      foreignKeys.push(key);
    }
  }
  const document = { tables, foreignKeys };
  if (!current.tables.length) document.tables = arrangeErdTables(document, heights);
  return parseErd(document) ? { document, added } : { error: "The model exceeds ERD limits or conflicts with an existing field or key." };
}
