import { generationIssues, rootScope, tanstackKinds } from "./document.ts";
import type { AppGraph, ViewNode } from "./document.ts";

function linkedSource(graph: AppGraph, target: string, input: string, kind: ViewNode["kind"], visited = new Set<string>()): ViewNode | undefined {
  if (visited.has(target)) return;
  const wire = graph.wires.find((item) => item.target === target && item.in === input);
  if (!wire) return;
  const node = graph.nodes.find(({ id }) => id === wire.source);
  if (node?.kind === kind) return node;
  if (node?.kind !== "Process") return;
  visited.add(target);
  return linkedSource(graph, node.id, kind === "Socket" ? "updates" : input, kind, visited);
}

function endpoint(value: string | undefined, kind: "Network" | "Socket", label: string) {
  if (value && /^\/(?!\/)[^\\?#\s]+$/.test(value)) return value;
  try {
    const url = new URL(value ?? "");
    if (url.hostname && !url.username && !url.password && (kind === "Socket"
      ? ["ws:", "wss:"] : ["http:", "https:"]).includes(url.protocol)) return url.href;
  } catch { /* Return the node-specific problem below. */ }
  throw new Error(`Configure the ${kind} endpoint for ${label}.`);
}

export function compileAppGraph(graph: AppGraph) {
  const issues = generationIssues(graph);
  if (!graph.routes.length) issues.push("Add and connect a route before generating.");
  if (graph.routes.some(({ path }) => /^\/api(?:\/|$)/i.test(path))) issues.push("Choose Page paths outside /api.");
  if (issues.length) throw new Error(issues.join("\n"));
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const placements = graph.placements.map(({ page, ...placement }) => ({ page, ...placement }));
  return {
    version: 1,
    libraries: tanstackKinds.filter((kind) => graph.nodes.some((node) => node.scope === rootScope && node.kind === kind)),
    routes: graph.routes.map(({ id, router, path }) => {
      const wire = graph.wires.find(({ source, out }) => source === router && out === id)!;
      const page = nodes.get(wire.target)!;
      return {
        id, path, label: page.label, placements: placements.filter((item) => item.page === page.id),
        bindings: graph.wires.filter(({ source, out }) => source === page.id && out.startsWith("param-"))
          .map(({ out, target, in: input }) => ({ param: out.slice(6), instance: target, input })),
      };
    }),
    instances: graph.nodes.filter((node) => node.kind === "Feature" && placements.some(({ instance }) => instance === node.id))
      .map((node) => {
        const definition = graph.definitions.find(({ id }) => id === node.ref)!;
        return {
          id: node.id, label: node.label, revision: definition.revision,
          components: graph.nodes.filter(({ kind, scope }) => kind === "UI" && scope === definition.id).map((component) => {
            const renderer = component.setting ?? "Todo list";
            if (!["Todo list", "CloudFormation IDE", "Text"].includes(renderer)) throw new Error(`Choose a component for ${component.label}.`);
            const network = linkedSource(graph, component.id, "value", "Network");
            const socket = linkedSource(graph, component.id, "value", "Socket");
            if (renderer === "Todo list" && !network) throw new Error(`Connect an HTTP data source for ${component.label}.`);
            const source = (data: ViewNode | undefined, kind: "Network" | "Socket") => data && {
              endpoint: endpoint(data.setting, kind, data.label),
              parameter: linkedSource(graph, data.id, "parameter", "Input")?.ref,
            };
            return { id: component.id, label: component.label, renderer, network: source(network, "Network"), socket: source(socket, "Socket") };
          }),
        };
      }),
  };
}
