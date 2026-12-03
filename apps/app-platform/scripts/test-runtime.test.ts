import { describe, expect, test } from "bun:test";
import { history, undo, undoDepth } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nextScheduledRuns, validateSchedule } from "../src/node-editors/runtime/schedule.ts";
import { parseHostRoutes, validateRuntime } from "../src/node-editors/runtime/settings.ts";
import { externalTemplateSync, syncTemplateBody } from "../src/node-editors/runtime/template-code-state.ts";
import { inspectTemplate, validateTemplate } from "../src/node-editors/runtime/template-data.ts";
import { loadHandlerTrace, traceHandler } from "../src/server/handler-source.ts";

describe("Runtime editor inputs", () => {
  test("validates project paths, references, job controls, and route uniqueness", () => {
    expect(validateRuntime("Compute", { handlerPath: "src/handler.ts", handlerExport: "default", sourceBindings: { "stores.docs": "node:1" } }))
      .toBeUndefined();
    expect(validateRuntime("Compute", { handlerPath: "../handler.ts" })).toContain("relative TypeScript");
    expect(validateRuntime("Compute", { sourceBindings: ["db"] })).toContain("Unsupported");
    expect(validateRuntime("AsyncJob", { batchSize: 12, batchWindow: 0 })).toContain("batching window");
    expect(validateRuntime("Realtime", { messageSchema: "[]" })).toContain("JSON object");
    expect(parseHostRoutes("/ -> static\n/docs/[id] -> server-rendered\n/api -> backend")).toEqual([
      { path: "/", destination: "static" }, { path: "/docs/[id]", destination: "server-rendered" }, { path: "/api", destination: "backend" },
    ]);
    expect(validateRuntime("Hosting", { routeDeclarations: "/api -> backend\n/api -> static" })).toContain("more than once");
    expect(validateRuntime("Hosting", { routeDeclarations: "/" + "a".repeat(11900) + "! -> backend" })).toContain("one route per line");
    expect(validateRuntime("Hosting", { routeDeclarations: "/api/ -> backend\n/api -> static" })).toContain("more than once");
  });

  test("previews stable local wall time across daylight saving and rejects invalid schedules", () => {
    const from = Date.parse("2026-03-07T08:00:00Z");
    const result = nextScheduledRuns("cron(30 9 * * ? *)", "America/Los_Angeles", from, 3);
    expect(result.runs.map(time => new Date(time).toISOString())).toEqual([
      "2026-03-07T17:30:00.000Z", "2026-03-08T16:30:00.000Z", "2026-03-09T16:30:00.000Z",
    ]);
    const fallback = nextScheduledRuns("30 1 * * *", "America/Los_Angeles", Date.parse("2026-11-01T07:00:00Z"), 2);
    expect(fallback.runs.map(time => new Date(time).toISOString())).toEqual([
      "2026-11-01T08:30:00.000Z", "2026-11-02T09:30:00.000Z",
    ]);
    expect(nextScheduledRuns("rate(5 minutes)", "UTC", 0, 2).runs).toEqual([300_000, 600_000]);
    expect(validateSchedule("cron(80 9 * * ? *)", "UTC")).toContain("Invalid cron field");
    expect(validateSchedule("rate(5 minutes)", "bad/timezone")).toContain("IANA time zone");
  });
});

describe("CloudFormation resource relationships", () => {
  test("keeps external template replacements out of code editor undo history", () => {
    let state = EditorState.create({ doc: "Stack A", extensions: [history()] });
    const sync = syncTemplateBody(state, "Stack B");
    expect(sync).toBeDefined();
    const transaction = state.update(sync!);
    expect(transaction.annotation(externalTemplateSync)).toBe(true);
    state = transaction.state;
    expect(undoDepth(state)).toBe(0);
    const undoEdit = () => undo({ state, dispatch: next => { state = next.state; } });
    expect(undoEdit()).toBe(false);
    state = state.update({ changes: { from: state.doc.length, insert: " changed" } }).state;
    expect(undoEdit()).toBe(true);
    expect(state.doc.toString()).toBe("Stack B");
    expect(syncTemplateBody(state, "Stack B")).toBeUndefined();
  });

  test("resolves supported YAML and JSON references with definition lines", () => {
    const inspected = inspectTemplate([
      "Parameters:", "  Name:", "    Type: String", "Resources:", "  Bucket:", "    Type: AWS::S3::Bucket",
      "  Worker:", "    Type: AWS::Lambda::Function", "    DependsOn: [Bucket]", "    Properties:",
      "      BucketName: !Ref Bucket", "      BucketArn: !GetAtt Bucket.Arn", "      Description: !Ref Name",
      "Outputs:", "  Account:", "    Value: !Ref AWS::AccountId",
    ].join("\n"));
    expect(inspected.diagnostics).toEqual([]);
    expect(inspected.resources[1]).toEqual({ id: "Worker", type: "AWS::Lambda::Function", line: 7 });
    expect(inspected.parameters[0].id).toBe("Name");
    expect(inspected.outputs[0].id).toBe("Account");
    expect(inspected.edges).toEqual([
      { from: "Worker", to: "Bucket", label: "DependsOn" },
      { from: "Worker", to: "Bucket", label: "Ref" },
      { from: "Worker", to: "Bucket", label: "GetAtt" },
    ]);
    const json = JSON.stringify({ Resources: {
      Bucket: { Type: "AWS::S3::Bucket" },
      Worker: { Type: "AWS::Lambda::Function", Properties: { Arn: { "Fn::GetAtt": ["Bucket", "Arn"] } } },
    } });
    expect(inspectTemplate(json).edges).toEqual([{ from: "Worker", to: "Bucket", label: "GetAtt" }]);
  });

  test("identifies unknown targets, cycles, maps and obvious plaintext credential literals", () => {
    const header = "Resources:\n  A:\n    Type: AWS::S3::Bucket\n";
    expect(validateTemplate(header + "    DependsOn: Missing")).toContain("unknown resource Missing");
    expect(validateTemplate(header + "    DependsOn: B\n  B:\n    Type: AWS::S3::Bucket\n    DependsOn: A")).toContain("cycle");
    expect(validateTemplate(header + "    Properties:\n      Password: dummy-text")).toContain("secret reference");
    expect(validateTemplate(header + '    Properties:\n      Password: "{{resolve:secretsmanager:credential:SecretString:password}}"')).toBeUndefined();
    expect(validateTemplate("Resources: [broken")).toContain("Line 1");
    expect(validateTemplate("Resources:\n  Provider:\n    Type: Custom::ServiceInput")).toBeUndefined();
  });
});

describe("Compute handler provenance and static flow", () => {
  test("traces the served value, branches, transforms, and declared resource references", () => {
    const result = traceHandler([
      "export async function handler(request: Request) {",
      "  const records = await DB.docs.list();",
      "  if (request.url) return Response.json(records.filter(row => row.visible));",
      "  return Response.json(unknownHandler(records));",
      "}",
    ].join("\n"), "handler.ts", "handler", { "DB.docs": "Document database" });
    expect(result.steps.some(item => item.kind === "served")).toBe(true);
    expect(result.steps.some(item => item.kind === "branch" && item.location.line === 3)).toBe(true);
    expect(result.steps.some(item => item.label === "Filter records")).toBe(true);
    expect(result.steps.some(item => item.kind === "source" && item.binding === "Document database" && item.location.line === 2)).toBe(true);
    expect(result.steps.some(item => item.kind === "unresolved" && item.label.includes("unknownHandler"))).toBe(true);
  });

  test("marks reassigned and mutated values unresolved without attributing their old data source", () => {
    for (const operation of ["records = [];", "records.push({});", "records[0] = {};"]) {
      const result = traceHandler([
        "export async function handler() {",
        "  let records = await Database.query();",
        `  ${operation}`,
        "  return Response.json(records);",
        "}",
      ].join("\n"), "handler.ts", "handler", { Database: "Old source" });
      expect(result.steps.some(item => item.binding === "Old source")).toBe(false);
      expect(result.steps.some(item => item.kind === "unresolved" && item.label.includes("records"))).toBe(true);
    }
    const rebound = traceHandler("export function handler() { let db = source; db = replacement; return db.query(); }",
      "handler.ts", "handler", { db: "Old source" });
    expect(rebound.steps.some(item => item.binding === "Old source")).toBe(false);
    expect(rebound.steps.some(item => item.kind === "unresolved" && item.label.includes("db"))).toBe(true);
  });

  test("reads only regular project files and the exact serving Git revision", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "app-runtime-"));
    const project = join(workspace, "apps", "demo");
    const path = join(project, "handler.ts");
    const git = (...args: string[]) => execFileSync("git", ["-C", workspace, ...args], { encoding: "utf8", stdio: "pipe" }).trim();
    try {
      mkdirSync(project, { recursive: true });
      writeFileSync(path, "export function handler() { return 'deployed'; }");
      writeFileSync(join(workspace, "outside.ts"), "export const handler = () => 'outside'");
      symlinkSync(join(workspace, "outside.ts"), join(project, "linked.ts"));
      git("init");
      git("add", "apps/demo/handler.ts", "apps/demo/linked.ts");
      git("-c", "user.email=test@example.com", "-c", "user.name=App platform test", "commit", "--quiet", "-m", "fixture revision");
      const sha = git("rev-parse", "HEAD");
      writeFileSync(path, "export function handler() { return 'draft'; }");
      const bound = { workspaceRoot: workspace, repoPath: "apps/demo", appId: "local", handlerPath: "handler.ts" };
      const draft = await loadHandlerTrace({ ...bound, mode: "draft" });
      const live = await loadHandlerTrace({ ...bound, mode: "live", deployedRevision: sha });
      expect(draft.sourceText).toContain("'draft'");
      expect(live.sourceText).toContain("'deployed'");
      expect(live.revision).toBe(sha);
      expect((await loadHandlerTrace({ ...bound, mode: "live", deployedRevision: "a".repeat(40) })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...bound, mode: "draft", handlerPath: "../../outside.ts" })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...bound, mode: "draft", handlerPath: "linked.ts" })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...bound, mode: "live", deployedRevision: sha, handlerPath: "linked.ts" })).source).toBe("unavailable");
      const sample = { workspaceRoot: workspace, repoPath: "apps/docs-web",
        appId: "10000000-0000-4000-8000-000000000005" };
      expect((await loadHandlerTrace({ ...sample, mode: "draft" })).source).toBe("sample");
      expect((await loadHandlerTrace({ ...sample, mode: "live" })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...sample, mode: "draft", handlerPath: "other.ts" })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...sample, mode: "draft", appId: "unrelated" })).source).toBe("unavailable");
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});
