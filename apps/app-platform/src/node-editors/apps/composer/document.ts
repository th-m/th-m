import { designId, displayLabel, hasShape } from "../../../design-system/document.ts";

export const tanstackKinds = ["Start", "Router", "Redact", "Query", "DB", "AI", "Store"] as const;
export const appKinds = [...tanstackKinds, "Page", "Feature", "Network", "Socket", "UI", "Process", "Input"] as const;
export type Kind = typeof appKinds[number];
const fieldKinds = ["text", "number", "boolean"] as const;
type FieldKind = typeof fieldKinds[number];
export type Field = { name: string; type: FieldKind; required: boolean };
type Shape = { kind: FieldKind | "record" | "list" | "interface"; fields?: Field[]; name?: string };
export type ViewNode = { id: string; scope: string; kind: Kind; label: string; x: number; y: number; ref?: string; setting?: string; dataType?: string };
export type Wire = { id: string; source: string; out: string; target: string; in: string };
export type RoutePath = { id: string; router: string; path: string };
export type Definition = { id: string; feature: string; name: string; revision: number; published: boolean };
export type Input = { id: string; revision: string; label: string; type: string; required: boolean };
export type LocalType = { id: string; revision: string; label: string; list: boolean; fields: Field[] };
export type Placement = { page: string; instance: string; column: number; row: number; width: number };
export type AppGraph = {
  version: 1; nodes: ViewNode[]; wires: Wire[]; routes: RoutePath[]; definitions: Definition[];
  inputs: Input[]; types: LocalType[]; placements: Placement[];
};

export const rootScope = "app";
export const builtInTypes = {
  text: { kind: "text" },
  number: { kind: "number" },
  boolean: { kind: "boolean" },
  "todo-list": { kind: "list", fields: [
    { name: "id", type: "text", required: true }, { name: "title", type: "text", required: true },
    { name: "completed", type: "boolean", required: true },
  ] },
  "workbench": { kind: "interface", name: "cloudformation-workbench" },
} satisfies Record<string, Shape>;
const isString = (v: unknown, limit: number) => typeof v === "string" && v.length <= limit;
const between = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const coordinates = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 10000;
const unique = (values: string[]) => new Set(values).size === values.length;

export function emptyAppGraph(): AppGraph {
  return { version: 1, nodes: [], wires: [], routes: [], definitions: [], inputs: [], types: [], placements: [] };
}

export function parseAppGraph(value: unknown): AppGraph | null {
  if (!hasShape(value, ["version", "nodes", "wires", "routes", "definitions", "inputs", "types", "placements"]) || value.version !== 1) return null;
  const lists = [value.nodes, value.wires, value.routes, value.definitions, value.inputs, value.types, value.placements];
  if (lists.some((items) => !Array.isArray(items) || items.length > 140)) return null;
  const graph = value as unknown as AppGraph;
  if (!graph.nodes.every((item) => hasShape(item, ["id", "scope", "kind", "label", "x", "y"], ["ref", "setting", "dataType"])
      && designId(item.id) && designId(item.scope) && appKinds.includes(item.kind as Kind) && displayLabel(item.label)
      && coordinates(item.x) && coordinates(item.y) && (item.ref === undefined || designId(item.ref))
      && (item.setting === undefined || isString(item.setting, 260)) && (item.dataType === undefined || isString(item.dataType, 120)))
      || !graph.wires.every((item) => hasShape(item, ["id", "source", "out", "target", "in"])
        && designId(item.id) && designId(item.source) && designId(item.target) && designId(item.out) && designId(item.in))
      || !graph.routes.every((item) => hasShape(item, ["id", "router", "path"])
        && designId(item.id) && designId(item.router) && isString(item.path, 180))
      || !graph.definitions.every((item) => hasShape(item, ["id", "feature", "name", "revision", "published"])
        && designId(item.id) && designId(item.feature) && displayLabel(item.name) && between(item.revision, 1, 9999) && typeof item.published === "boolean")
      || !graph.inputs.every((item) => hasShape(item, ["id", "revision", "label", "type", "required"])
        && designId(item.id) && designId(item.revision) && displayLabel(item.label) && isString(item.type, 120) && typeof item.required === "boolean")
      || !graph.types.every((item) => hasShape(item, ["id", "revision", "label", "list", "fields"])
        && designId(item.id) && designId(item.revision) && displayLabel(item.label) && typeof item.list === "boolean"
        && Array.isArray(item.fields) && item.fields.length <= 24 && item.fields.every((field) =>
          hasShape(field, ["name", "type", "required"]) && designId(field.name) && fieldKinds.includes(field.type as FieldKind) && typeof field.required === "boolean")
        && unique(item.fields.map(({ name }) => name)))
      || !graph.placements.every((item) => hasShape(item, ["page", "instance", "column", "row", "width"])
        && designId(item.page) && designId(item.instance) && between(item.column, 1, 12) && between(item.row, 1, 100) && between(item.width, 1, 12)
        && Number(item.column) + Number(item.width) <= 13)) return null;
  if (![graph.nodes, graph.wires, graph.routes, graph.definitions].every((items) => unique(items.map(({ id }) => id)))
      || !unique(graph.definitions.map(({ feature, revision }) => feature + ":" + revision))
      || !unique(graph.inputs.map(({ revision, id }) => revision + ":" + id))
      || !unique(graph.types.map(({ revision, id }) => revision + ":" + id))
      || !unique(graph.placements.map(({ page, instance }) => page + ":" + instance))) return null;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const definitions = new Set(graph.definitions.map(({ id }) => id));
  if (graph.nodes.some(({ scope, kind, ref }) => (scope !== rootScope && !definitions.has(scope))
    || (kind === "Feature" && (scope !== rootScope || !ref || !definitions.has(ref)))
    || ((kind === "Router" || kind === "Page") && scope !== rootScope))
    || graph.wires.some(({ source, target }) => !nodes.has(source) || !nodes.has(target) || source === target || nodes.get(source)?.scope !== nodes.get(target)?.scope)
    || graph.routes.some(({ router }) => nodes.get(router)?.kind !== "Router")
    || [...graph.inputs, ...graph.types].some(({ revision }) => !definitions.has(revision))
    || graph.placements.some(({ page, instance }) => nodes.get(page)?.kind !== "Page" || nodes.get(instance)?.kind !== "Feature")) return null;
  return graph;
}

export type Port = { id: string; label: string; channel: "route" | "data"; shape?: Shape; required?: boolean };

export function resolveType(graph: AppGraph, revision: string, type: string): Shape | undefined {
  if (Object.hasOwn(builtInTypes, type)) return builtInTypes[type as keyof typeof builtInTypes];
  const local = graph.types.find((item) => item.revision === revision && item.id === type);
  return local && { kind: local.list ? "list" : "record", fields: local.fields };
}

export function compatible(source: Shape | undefined, target: Shape | undefined) {
  if (!source || !target || source.kind !== target.kind) return false;
  if (target.kind === "interface") return source.name === target.name;
  return (target.fields ?? []).every((field) => {
    const offered = source.fields?.find(({ name }) => name === field.name);
    return offered ? offered.type === field.type && (!field.required || offered.required) : !field.required;
  });
}

export function routeParameters(path: string) {
  return path.split("/").filter((segment) => /^\$[A-Za-z][a-z\d_]*$/i.test(segment)).map((segment) => segment.slice(1));
}

export function ports(graph: AppGraph, node: ViewNode): { inputs: Port[]; outputs: Port[] } {
  const routePort = (id: string, label: string): Port => ({ id, label, channel: "route" });
  const dataPort = (id: string, label: string, shape: Shape | undefined, required = false): Port =>
    ({ id, label, channel: "data", shape, required });
  const type = (name?: string) => resolveType(graph, node.scope, name ?? "todo-list");
  if (node.kind === "Router") return { inputs: [], outputs: graph.routes.filter(({ router }) => router === node.id)
    .map(({ id, path }) => routePort(id, path || "New route")) };
  if (node.kind === "Page") {
    const incoming = graph.wires.filter((wire) => wire.target === node.id && wire.in === "route");
    const parameters = incoming.map((wire) => routeParameters(graph.routes.find(({ id }) => id === wire.out)?.path ?? ""));
    return { inputs: [routePort("route", "Route")], outputs: (parameters[0] ?? [])
      .filter((name) => parameters.every((group) => group.includes(name)))
      .map((name) => dataPort("param-" + name, name, builtInTypes.text)) };
  }
  if (node.kind === "Feature") return { outputs: [], inputs: graph.inputs.filter(({ revision }) => revision === node.ref)
    .map((input) => dataPort(input.id, input.label, resolveType(graph, input.revision, input.type), input.required)) };
  if (node.kind === "Input") {
    const input = graph.inputs.find(({ id, revision }) => id === node.ref && revision === node.scope);
    return { inputs: [], outputs: input ? [dataPort("value", input.label, type(input.type))] : [] };
  }
  if (node.kind === "Network" || node.kind === "Socket") return {
    inputs: [dataPort("parameter", "Parameter", builtInTypes.text)], outputs: [dataPort("value", "Data", type(node.dataType))],
  };
  if (node.kind === "Process" || node.kind === "UI") return {
    inputs: [dataPort("value", "Data", type(node.dataType)), ...(node.kind === "Process" ? [dataPort("updates", "Updates", type(node.dataType))] : [])],
    outputs: node.kind === "Process" ? [dataPort("value", "Result", type(node.dataType))] : [],
  };
  return { inputs: [], outputs: [] };
}

export function wireIssue(graph: AppGraph, wire: Wire) {
  const from = graph.nodes.find(({ id }) => id === wire.source);
  const to = graph.nodes.find(({ id }) => id === wire.target);
  const output = from && ports(graph, from).outputs.find(({ id }) => id === wire.out);
  const input = to && ports(graph, to).inputs.find(({ id }) => id === wire.in);
  if (!output || !input || from?.scope !== to?.scope) return "The connection names a missing port.";
  if (output.channel !== input.channel || (input.channel === "data" && !compatible(output.shape, input.shape))) {
    return `${from?.label} · ${output.label} is incompatible with ${to?.label} · ${input.label}.`;
  }
  if (input.channel === "route" && graph.wires.some((item) => item.id !== wire.id && item.source === wire.source && item.out === wire.out)) {
    return "A Router output can connect to one Page.";
  }
  if (input.channel === "data" && graph.wires.some((item) => item.id !== wire.id && item.target === wire.target && item.in === wire.in
    && (from?.kind !== "Page" || graph.nodes.find(({ id }) => id === item.source)?.kind !== "Page" || item.source === wire.source))) {
    return "This input already has a source in this scope.";
  }
}

export function generationIssues(graph: AppGraph): string[] {
  const problems = graph.wires.flatMap((wire) => {
    const issue = wireIssue(graph, wire);
    return issue ? [issue] : [];
  });
  const seen = new Set<string>();
  for (const item of graph.routes) {
    const normalized = item.path.toLowerCase().replace(/\$[\w]+/g, "$");
    if (!/^\/(?:[\w-]+|\$[A-Za-z][\w]*)(?:\/(?:[\w-]+|\$[A-Za-z][\w]*))*$|^\/$/.test(item.path)
      || seen.has(normalized) || !unique(routeParameters(item.path))) problems.push(`Check route ${item.path || "(empty)"}.`);
    seen.add(normalized);
    if (!graph.wires.some(({ source, out }) => source === item.router && out === item.id)) problems.push(`Connect ${item.path || "the unnamed route"} to a Page.`);
  }
  for (const node of graph.nodes) {
    if (node.kind !== "Feature" || !graph.placements.some(({ instance }) => instance === node.id)) continue;
    if (!graph.definitions.find(({ id }) => id === node.ref)?.published) problems.push(`Save a Feature revision for ${node.label}.`);
    for (const port of ports(graph, node).inputs.filter(({ required }) => required)) {
      const incoming = graph.wires.filter(({ target, in: input }) => target === node.id && input === port.id);
      const pages = graph.placements.filter(({ instance }) => instance === node.id);
      if (pages.some(({ page }) => !incoming.some(({ source }) => source === page || graph.nodes.find(({ id }) => id === source)?.kind !== "Page"))) {
        problems.push(`Connect the required input ${node.label} · ${port.label} for every Page that places it.`);
      }
    }
  }
  return problems;
}

function normalized(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalized);
  if (value && typeof value === "object") return Object.fromEntries(
    Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalized(item)]),
  );
  return value;
}

function revisionSnapshot(graph: AppGraph, id: string) {
  const nodes = graph.nodes.filter(({ scope }) => scope === id);
  const ids = new Set(nodes.map((node) => node.id));
  return JSON.stringify(normalized({
    definition: graph.definitions.find((item) => item.id === id),
    nodes, wires: graph.wires.filter(({ source }) => ids.has(source)),
    inputs: graph.inputs.filter(({ revision }) => revision === id),
    types: graph.types.filter(({ revision }) => revision === id),
  }));
}

export function publishedRevisionsPreserved(previous: AppGraph | undefined, next: AppGraph | undefined) {
  return !previous || previous.definitions.every(({ id, published }) =>
    !published || (!!next && revisionSnapshot(previous, id) === revisionSnapshot(next, id)));
}
