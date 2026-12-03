import { describe, expect, test } from "bun:test";
import { history, undo, undoDepth } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { NodeEditorProps } from "../src/node-editors/contract.ts";
import { RuntimeEditor } from "../src/node-editors/runtime/index.tsx";
import { describeDurableTemplate, stageDurableTemplate } from "../src/node-editors/runtime/durable-template.ts";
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

  test("checks Realtime sample field types against nested JSON declarations", () => {
    const messageSchema = JSON.stringify({
      type: "object", properties: {
        update: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
        changes: { type: "array", items: { type: "integer" } },
      }, required: ["update", "changes"],
    });
    const settings = { namespace: "documents", channel: "updates", messageSchema };
    expect(validateRuntime("Realtime", { ...settings, messageExample: '{"update":{"name":"Demo"},"changes":[1]}' })).toBeUndefined();
    expect(validateRuntime("Realtime", { ...settings, messageExample: '{"update":{"name":13},"changes":[]}' }))
      .toBe("Sample message $.update.name must be string.");
    expect(validateRuntime("Realtime", { ...settings, messageExample: '{"update":{"name":"Demo"},"changes":[1.5]}' }))
      .toBe("Sample message $.changes[0] must be integer.");
    expect(validateRuntime("Realtime", { ...settings, messageExample: '{"update":{},"changes":[]}' }))
      .toBe("Sample message $.update is missing required field name.");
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
    const afterFirstRun = nextScheduledRuns("30 1 * * *", "America/Los_Angeles", Date.parse("2026-11-01T08:55:00Z"), 1);
    expect(afterFirstRun.runs.map(time => new Date(time).toISOString())).toEqual(["2026-11-02T09:30:00.000Z"]);
    const halfHourJump = nextScheduledRuns("cron(35 2 * * ? *)", "Australia/Lord_Howe", Date.parse("2026-10-03T15:15:00Z"), 1);
    expect(halfHourJump.runs.map(time => new Date(time).toISOString())).toEqual(["2026-10-03T15:35:00.000Z"]);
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

  test("leaves ordinary property maps with a Ref key alone", () => {
    const template = JSON.stringify({ Resources: {
      Bucket: { Type: "Custom::ServiceInput", Properties: { Options: { Ref: "ordinary value", Name: "mode" } } },
    } });
    expect(inspectTemplate(template).edges).toEqual([]);
    expect(validateTemplate(template)).toBeUndefined();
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

  test("resolves export aliases and follows the fallback after an early return", () => {
    const source = [
      "const serve = (request: Request) => {",
      "  if (request.url) return database.query();",
      "  return cache.get();",
      "};",
      "export { serve as handleRequest };",
      "export default serve;",
    ].join("\n");
    for (const handler of ["default", "handleRequest"]) {
      const result = traceHandler(source, "handler.ts", handler, { database: "Database", cache: "Cache" });
      const branches = result.steps.filter(item => item.kind === "branch");
      expect(branches.map(branch => branch.label)).toEqual(["request.url", "request.url"]);
      expect(result.links.filter(item => branches.some(branch => branch.id === item.to)).map(item => item.label))
        .toEqual(["True", "False"]);
      expect(result.steps.filter(item => item.kind === "source").map(item => item.binding)).toEqual(["Database", "Cache"]);
    }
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
      const bound = { workspaceRoot: workspace, repoPath: "apps/demo", projectId: "local", handlerPath: "handler.ts" };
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
        projectId: "10000000-0000-4000-8000-000000000005" };
      expect((await loadHandlerTrace({ ...sample, mode: "draft" })).source).toBe("sample");
      expect((await loadHandlerTrace({ ...sample, mode: "live" })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...sample, mode: "draft", handlerPath: "other.ts" })).source).toBe("unavailable");
      expect((await loadHandlerTrace({ ...sample, mode: "draft", projectId: "unrelated" })).source).toBe("unavailable");
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});

describe("Lambda Durable Functions", () => {
  const kms = "arn:aws:kms:us-east-1:111122223333:key/11111111-2222-3333-4444-555555555555";
  const configuration = { ExecutionTimeout: 3600, RetentionPeriodInDays: 30, KMSKeyArn: kms };
  const template = [
    "Resources:",
    "  EventHandler:",
    "    Type: AWS::Lambda::Function",
    "    Properties:",
    "      FunctionName: event-handler",
    "      Runtime: nodejs24.x",
    "      Role: !GetAtt ExecutionRole.Arn",
    "  ExecutionRole:",
    "    Type: AWS::IAM::Role",
  ].join("\n");

  test("enforces durable AWS property bounds and preserves the ordinary Compute modes", () => {
    expect(validateRuntime("Compute", { runtime: "serverless" })).toBeUndefined();
    expect(validateRuntime("Compute", { runtime: "container" })).toBeUndefined();
    expect(validateRuntime("Compute", { runtime: "durable", durableConfig: configuration })).toBeUndefined();
    expect(validateRuntime("Compute", { runtime: "durable", durableConfig: { ExecutionTimeout: 31_622_400 } })).toBeUndefined();
    expect(validateRuntime("Compute", { runtime: "durable" })).toContain("timeout");
    expect(validateRuntime("Compute", { runtime: "durable", durableConfig: { ...configuration, ExecutionTimeout: 31_622_401 } }))
      .toContain("31,622,400");
    expect(validateRuntime("Compute", { runtime: "durable", durableConfig: { ...configuration, RetentionPeriodInDays: 91 } }))
      .toContain("1 to 90");
    expect(validateRuntime("Compute", { runtime: "durable", durableConfig: { ...configuration, KMSKeyArn: "arn:aws:s3:::bucket" } }))
      .toContain("KMS key ARN");
    expect(validateRuntime("Compute", { runtime: "container", durableConfig: configuration })).toContain("require the Lambda Durable");
  });

  test("stages DurableConfig only on the selected resource in the existing template", () => {
    expect(describeDurableTemplate(template, "EventHandler")).toEqual({ eventFunction: true, hasFunctionName: true, configuration: undefined });
    const updated = stageDurableTemplate(template, "EventHandler", configuration);
    expect(describeDurableTemplate(updated, "EventHandler")).toEqual({ eventFunction: false, hasFunctionName: true, configuration });
    expect(updated).toContain("Role: !GetAtt ExecutionRole.Arn");
    expect(validateTemplate(updated)).toBeUndefined();
    expect(inspectTemplate(updated).resources.map(resource => resource.id)).toEqual(["EventHandler", "ExecutionRole"]);
    expect(inspectTemplate(updated).edges).toEqual([{ from: "EventHandler", to: "ExecutionRole", label: "GetAtt" }]);
    expect(() => stageDurableTemplate(template, "ExecutionRole", configuration)).toThrow("AWS::Lambda::Function");

    const dynamic = updated.replace(`KMSKeyArn: ${kms}`, "KMSKeyArn: !Ref KeyArn");
    expect(() => stageDurableTemplate(dynamic, "EventHandler", configuration)).toThrow("dynamic or unsupported");
    expect(validateTemplate(updated.replace("ExecutionTimeout: 3600", "ExecutionTimeout: 0"))).toContain("execution timeout");
    expect(validateTemplate(updated.replace("ExecutionTimeout: 3600", "ExecutionTimeout: []"))).toContain("execution timeout");
    expect(stageDurableTemplate(updated, "EventHandler", { ExecutionTimeout: 1 })).not.toContain("RetentionPeriodInDays");
    const json = JSON.stringify({ Resources: { Handler: { Type: "AWS::Lambda::Function", Properties: { Runtime: "nodejs24.x" } } } });
    const updatedJson = JSON.parse(stageDurableTemplate(json, "Handler", configuration));
    expect(updatedJson.Resources.Handler.Properties).toEqual({ Runtime: "nodejs24.x", DurableConfig: configuration });
  });

  test("recognizes aliased SDK wrappers and attributes step data and standalone waits to their source lines", () => {
    const code = [
      'import { withDurableExecution as run } from "@aws/durable-execution-sdk-js";',
      'export const handler = run(async (_request, workflow) => {',
      '  const records = await workflow.step("load-index", async () => recordsSource.read());',
      '  await workflow.wait("wait-to-retry", { minutes: 2, seconds: 1 });',
      '  return await workflow.step("normalize", async () => records.map(row => row.id));',
      '});',
    ].join("\n");
    const trace = traceHandler(code, "handler.ts", "handler", { recordsSource: "Record index" }, true);
    expect(trace.durableFlow?.status).toBe("resolved");
    expect(trace.durableFlow?.steps.slice(1).map(step => [step.kind, step.label, step.location.line])).toEqual([
      ["step", "load-index", 3], ["wait", "wait-to-retry", 4], ["step", "normalize", 5],
    ]);
    expect(trace.durableFlow?.steps[2].detail).toBe("2 minutes, 1 second");
    expect(trace.durableFlow?.links).toHaveLength(3);
    expect(trace.steps.some(step => step.binding === "Record index")).toBe(true);
  });

  test("labels dynamic durable paths partial, skips shadowed names, and distinguishes ordinary wait functions", () => {
    const code = [
      'import * as durable from "@aws/durable-execution-sdk-js";',
      'export const handler = durable.withDurableExecution(async (request, ctx) => {',
      '  const inspect = async (ctx) => await ctx.wait("ordinary", { seconds: 1 });',
      '  if (request.flag) await ctx.wait("conditional", { seconds: 2 });',
      '  await ctx.wait(request.duration);',
      '  await ctx.parallel([]);',
      '});',
    ].join("\n");
    const trace = traceHandler(code, "handler.ts");
    expect(trace.durableFlow?.status).toBe("partial");
    expect(trace.durableFlow?.steps.map(({ label }) => label)).toEqual(["Durable handler", "conditional", "Wait", "parallel"]);
    expect(trace.durableFlow?.steps[1].kind).toBe("unresolved");
    expect(trace.durableFlow?.steps[2].detail).toBe("Duration not resolved");
    expect(trace.durableFlow?.steps[3].detail).toBe("Unsupported durable operation");
    expect(traceHandler("export function handler(ctx) { return ctx.wait(); }", "handler.ts").durableFlow).toBeUndefined();
    expect(traceHandler("export function handler(ctx) { return ctx.wait(); }", "handler.ts", "handler", {}, true).durableFlow?.status)
      .toBe("unavailable");
  });

  test("serves the labeled durable example only to the draft fixture scope", async () => {
    const options = {
      workspaceRoot: "/", repoPath: "apps/docs-web", projectId: "10000000-0000-4000-8000-000000000005", durable: true,
    };
    const trace = await loadHandlerTrace({ ...options, mode: "draft" });
    expect(trace.source).toBe("sample");
    expect(trace.path).toMatch(/-durable\.ts$/);
    expect(trace.durableFlow?.steps.map(step => step.kind)).toEqual(["entry", "step", "wait", "step"]);
    expect((await loadHandlerTrace({ ...options, mode: "live" })).source).toBe("unavailable");
  });
});

describe("Node-specific runtime views", () => {
  const node = { id: "runtime-node", type: "Fixture", name: "Fixture", blockType: "fixture", tone: "data", inputs: [], outputs: [] } as const;
  const editor = (kind: NodeEditorProps["kind"], settings: NodeEditorProps["settings"], template?: string) =>
    renderToStaticMarkup(createElement(RuntimeEditor, {
      kind, edit: false, settings, changeSettings: () => {}, node: { ...node, inputs: [], outputs: [] }, template,
    }));

  test("exposes channel and job inspectors with configured flow details", () => {
    const channel = editor("Realtime", { namespace: "documents", channel: "updates", messageExample: '{"id":7}' });
    expect(channel).toContain('aria-label="Channel inspector"');
    expect(channel).toContain("Namespace · documents");
    expect(channel).toContain("Sample message");
    const job = editor("AsyncJob", { handlerPath: "src/jobs/worker.ts", deliveryAttempts: 4, trackStatus: true });
    expect(job).toContain('aria-label="Job step inspector"');
    expect(job).toContain("src/jobs/worker.ts");
    expect(job).toContain("Dead-letter queue");
    expect(job).toContain("No job runs recorded");
  });

  test("exposes Hosting route selection and honest runtime fallbacks", () => {
    const hosting = editor("Hosting", { routeDeclarations: "/api -> backend\n/docs/[id] -> server-rendered" });
    expect(hosting).toContain('aria-label="Inspect route /docs/[id]"');
    expect(hosting).toContain('aria-label="Route inspector"');
    expect(hosting).toContain("Site address unavailable");
    expect(hosting).toContain("Binding unavailable");
    const stack = editor("CloudFormation stack", {}, "Resources:\n  Queue:\n    Type: AWS::SQS::Queue");
    expect(stack).toContain("CloudFormation resource dependencies");
    expect(stack).toContain("Provider stack events unavailable");
  });
});
