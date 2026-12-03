import { emptyAppGraph, rootScope, tanstackKinds } from "./document.ts";
import type { AppGraph, Kind } from "./document.ts";

export function sampleGraph(): AppGraph {
  const graph = emptyAppGraph();
  function node(id: string, kind: Kind, label: string, scope = rootScope, settings = {}) {
    const index = graph.nodes.filter((item) => item.scope === scope).length;
    graph.nodes.push({ id, scope, kind, label, x: (index % 4) * 235, y: Math.floor(index / 4) * 155, ...settings });
  }
  function wire(source: string, out: string, target: string, input: string) {
    graph.wires.push({ id: `wire-${graph.wires.length + 1}`, source, out, target, in: input });
  }
  for (const kind of tanstackKinds) node(`tanstack-${kind.toLowerCase()}`, kind, kind);
  for (const [page, path, label] of [
    ["todos", "/projects/$projectId/todos", "Project Todos"],
    ["overview", "/projects/$projectId/overview", "Project Overview"],
  ]) {
    const pathId = `path-${page}`;
    node(page, "Page", label);
    graph.routes.push({ id: pathId, router: "tanstack-router", path });
    wire("tanstack-router", pathId, page, "route");
    wire(page, "param-projectId", "todo-instance", "project-id");
  }
  graph.definitions = [
    { id: "todo-v1", feature: "todo-feature", revision: 1, name: "Todo", published: true },
    { id: "ide-v1", feature: "ide-feature", revision: 1, name: "CloudFormation IDE", published: true },
  ];
  node("todo-instance", "Feature", "Todo", rootScope, { ref: "todo-v1" });
  node("ide-instance", "Feature", "CloudFormation IDE", rootScope, { ref: "ide-v1" });
  node("todo-duplicate", "Feature", "Independent Todo", rootScope, { ref: "todo-v1" });
  wire("overview", "param-projectId", "todo-duplicate", "project-id");
  graph.inputs.push({ id: "project-id", revision: "todo-v1", label: "projectId", type: "text", required: true });
  graph.types.push({ id: "todo-shape", revision: "todo-v1", label: "Todo item", list: true, fields: [
    { name: "id", type: "text", required: true }, { name: "title", type: "text", required: true },
    { name: "completed", type: "boolean", required: true },
  ] });
  node("todo-input", "Input", "Project input", "todo-v1", { ref: "project-id" });
  node("todo-network", "Network", "Read todos", "todo-v1", { setting: "/api/todos" });
  node("todo-socket", "Socket", "Live updates", "todo-v1", { setting: "/api/todo-updates" });
  node("todo-process", "Process", "Process todos", "todo-v1", { dataType: "todo-shape" });
  node("todo-ui", "UI", "Todo list", "todo-v1", { setting: "Todo list", dataType: "todo-shape" });
  node("ide-ui", "UI", "Code editor", "ide-v1", { setting: "CloudFormation IDE" });
  wire("todo-input", "value", "todo-network", "parameter");
  wire("todo-input", "value", "todo-socket", "parameter");
  wire("todo-network", "value", "todo-process", "value");
  wire("todo-socket", "value", "todo-process", "updates");
  wire("todo-process", "value", "todo-ui", "value");
  graph.placements = [
    { page: "todos", instance: "todo-instance", row: 1, column: 1, width: 4 },
    { page: "todos", instance: "ide-instance", row: 1, column: 5, width: 8 },
    { page: "overview", instance: "ide-instance", row: 1, column: 1, width: 8 },
    { page: "overview", instance: "todo-instance", row: 1, column: 9, width: 4 },
    { page: "overview", instance: "todo-duplicate", row: 2, column: 9, width: 4 },
  ];
  return graph;
}
