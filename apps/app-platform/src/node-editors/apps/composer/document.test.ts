import { expect, test } from "bun:test";
import { compileAppGraph } from "./compile.ts";
import { compatible, generationIssues, parseAppGraph, publishedRevisionsPreserved, wireIssue } from "./document.ts";
import { sampleGraph } from "./sample.ts";

test("compiles stable route outputs and shared and duplicate Feature instances", () => {
  const graph = sampleGraph();
  expect(parseAppGraph(graph)).toEqual(graph);
  expect(generationIssues(graph)).toEqual([]);
  const result = compileAppGraph(graph);
  expect(result.libraries).toHaveLength(7);
  expect(result.routes[0].bindings[0]).toEqual({ instance: "todo-instance", param: "projectId", input: "project-id" });
  expect(result.routes[1].placements.map(({ instance }) => instance)).toContain("todo-instance");
  expect(result.routes[1].placements.map(({ instance }) => instance)).toContain("todo-duplicate");
  expect(result.instances[0].components[0].socket?.endpoint).toBe("/api/todo-updates");
  graph.routes[0].path = "/projects/$projectId/my-todos";
  expect(generationIssues(graph)).toEqual([]);
  expect(compileAppGraph(graph).routes[0].id).toBe(result.routes[0].id);
});

test("checks required shapes, incompatible route ports and immutable Feature revisions", () => {
  const graph = sampleGraph();
  const wire = graph.wires.find(({ out, target }) => out === "param-projectId" && target === "todo-instance")!;
  graph.inputs[0].type = "number";
  expect(wireIssue(graph, wire)).toContain("incompatible");
  const field = { name: "id", type: "text", required: true } as const;
  expect(compatible({ kind: "record", fields: [{ ...field, required: false }] }, { kind: "record", fields: [field] })).toBe(false);
  expect(compatible({ kind: "record", fields: [field] }, { kind: "record", fields: [field] })).toBe(true);
  expect(publishedRevisionsPreserved(sampleGraph(), graph)).toBe(false);
});
