import { maxDraftCoordinate } from "./draft-data";
import type { ErdDocument, ErdTable } from "./erd-data";

export const erdCardWidth = 224;
const columnWidth = 320;
const rowGap = 56;
const gridColumns = 3;
type Heights = ReadonlyMap<string, number>;
type Point = Pick<ErdTable, "x" | "y">;

const estimatedHeight = (fieldCount: number) => 38 + Math.max(30, fieldCount * 30);

function tableHeight(table: ErdTable, heights: Heights) {
  return heights.get(table.id) ?? estimatedHeight(table.fields.length);
}

export function placeNewTable(tables: ErdTable[], heights: Heights, fieldCount = 0): Point {
  const byRow = [...tables].sort((a, b) => a.y - b.y);
  const newHeight = estimatedHeight(fieldCount);
  function openSlot(startY: number) {
    let position = { x: 0, y: Infinity };
    for (let column = 0; column < gridColumns; column++) {
      const x = column * columnWidth;
      let y = startY;
      for (const table of byRow) {
        if (Math.abs(table.x - x) >= erdCardWidth + rowGap) continue;
        const below = Math.ceil(table.y + tableHeight(table, heights) + rowGap);
        if (table.y - rowGap < y + newHeight && below > y) y = below;
      }
      if (y < position.y) position = { x, y };
    }
    return position;
  }
  const position = openSlot(0);
  return position.y <= maxDraftCoordinate - newHeight ? position : openSlot(rowGap - maxDraftCoordinate);
}

function placeRelatedTables(tables: ErdTable[], parents: ReadonlyMap<string, Set<string>>, heights: Heights, top: number) {
  const columns = new Map<string, number>();
  const remaining = [...tables];
  while (remaining.length > 0) {
    // A cycle has no root. Start it at the first remaining table to keep the layout repeatable.
    const ready = remaining.filter(({ id }) => [...(parents.get(id) ?? [])].every((parent) => columns.has(parent)));
    for (const table of ready.length > 0 ? ready : [remaining[0]]) {
      const upstream = [...(parents.get(table.id) ?? [])].map((parent) => (columns.get(parent) ?? -1) + 1);
      columns.set(table.id, Math.max(0, ...upstream));
      remaining.splice(remaining.indexOf(table), 1);
    }
  }
  const bottoms = new Map<number, number>();
  const positions = new Map<string, Point>();
  for (const table of tables) {
    const column = columns.get(table.id) ?? 0;
    const y = bottoms.get(column) ?? top;
    positions.set(table.id, { x: column * columnWidth, y });
    bottoms.set(column, y + tableHeight(table, heights) + rowGap);
  }
  return { positions, bottom: Math.max(top, ...bottoms.values()) };
}

export function arrangeErdTables(document: ErdDocument, heights: Heights): ErdTable[] {
  const owners = new Map(document.tables.flatMap((table) => table.fields.map((field) => [field.id, table.id] as const)));
  const parents = new Map(document.tables.map((table) => [table.id, new Set<string>()]));
  const neighbors = new Map(document.tables.map((table) => [table.id, new Set<string>()]));
  for (const edge of document.foreignKeys) {
    const child = owners.get(edge.sourceField);
    const parent = owners.get(edge.targetField);
    if (!child || !parent || child === parent) continue;
    parents.get(child)?.add(parent);
    neighbors.get(child)?.add(parent);
    neighbors.get(parent)?.add(child);
  }

  const positions = new Map<string, Point>();
  const independent: ErdTable[] = [];
  let rowTop = 0;
  for (const table of document.tables) {
    if (positions.has(table.id)) continue;
    if (!neighbors.get(table.id)?.size) {
      independent.push(table);
      continue;
    }
    const group = new Set([table.id]);
    for (const id of group) {
      for (const neighbor of neighbors.get(id) ?? []) group.add(neighbor);
    }
    const layout = placeRelatedTables(document.tables.filter(({ id }) => group.has(id)), parents, heights, rowTop);
    for (const [id, position] of layout.positions) positions.set(id, position);
    rowTop = layout.bottom;
  }
  for (let index = 0; index < independent.length; index += gridColumns) {
    const row = independent.slice(index, index + gridColumns);
    row.forEach((table, column) => positions.set(table.id, { x: column * columnWidth, y: rowTop }));
    rowTop += Math.max(...row.map((table) => tableHeight(table, heights))) + rowGap;
  }
  return document.tables.map((table) => ({ ...table, ...positions.get(table.id) }));
}
