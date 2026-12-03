export const tablerAssetRoot = "/tabler-icons/";
export type TablerIconEntry = readonly [id: string, tags: readonly string[]];
type IndexedIcon = { id: string; names: string[]; tags: Set<string> };
export type TablerIndex = IndexedIcon[];
export const tableIconFallback = "table";
const commonTableIcons = new Map([["document", "file-description"], ["user", "user"], ["version", "versions"]]);

export function isOutlineId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function iconSearchTerms(value: string) {
  return value.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

export function prepareTablerIndex(entries: readonly TablerIconEntry[]): TablerIndex {
  return entries.map(([id, tags]) => ({ id, names: id.split("-"), tags: new Set(tags.flatMap(iconSearchTerms)) }));
}

function matches({ id, names, tags }: IndexedIcon, terms: string[]) {
  let score = 0;
  for (const term of terms) {
    if (names.includes(term)) score += 8;
    else if (tags.has(term)) score += 4;
    else if (term.length > 2 && names.some((name) => name.startsWith(term))) score += 2;
    else return 0;
  }
  return score + (id === terms.join("-") ? 20 : 0) + (id.endsWith("-off") ? -1 : 0);
}

export function searchTabler(entries: TablerIndex, query: string, limit = entries.length) {
  const terms = iconSearchTerms(query.trim()).slice(0, 8);
  if (terms.length === 0) return entries.slice(0, limit).map(({ id }) => id);
  return entries.flatMap((entry) => {
    const score = matches(entry, terms);
    return score > 0 ? [{ id: entry.id, score }] : [];
  }).sort((a, b) => b.score - a.score || a.id.length - b.id.length || a.id.localeCompare(b.id))
    .slice(0, limit).map(({ id }) => id);
}

export function automaticTableIcon(entries: TablerIndex, name: string) {
  const terms = iconSearchTerms(name);
  if (!terms.length) return tableIconFallback;
  const compact = terms.join("-");
  const candidates = entries.filter(({ id }) => !id.endsWith("-off"));
  const singular = terms.map((word) => word.length > 3 ? word.replace(/(?:ies|s)$/, (tail) => tail === "ies" ? "y" : "") : word);
  const alias = commonTableIcons.get(singular[0] ?? "");
  const common = candidates.find(({ id }) => id === alias)?.id;
  const known = candidates.find(({ id }) => id === compact)?.id;
  return known ?? (terms.length === 1 ? common : undefined)
    ?? searchTabler(candidates, singular.join(" "), 1)[0] ?? common ?? tableIconFallback;
}
