import { atlasProjectId } from "./fixture-projects";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { draftBlocks } from "../src/draft-catalog";
import type { DraftDocument, SavedDraft } from "../src/draft-data";
import type { NodeSettings } from "../src/node-editor-data";
import { projectSettingDesign } from "../src/node-editors/data-services/config-data";
import type { NodeEditorResult } from "../src/node-editors/editor-data";
import { filteredSampleLogs } from "../src/node-editors/observability/examples";
import { moveWidget, readLogSettings, readMetrics, readWidgets } from "../src/node-editors/observability/settings";
import type { DashboardWidget } from "../src/node-editors/observability/settings";
import { createFixtureGraphHandler } from "../src/server/graph-api";

const scope = { tenant: "atlas-demo", project: atlasProjectId, environment: "preview" };
const kinds = ["Metrics", "Logger", "Tracer", "Dashboard", "AppSetting", "Secret", "Compute"] as const;

export async function verifyObservabilityAndConfigurationApi(socket: string) {
  const handler = createFixtureGraphHandler({ APP_PLATFORM_DB_SOCKET: socket });
  const server = createServer((req, res) => handler.middleware(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const headers = { "Content-Type": "application/json", Origin: origin };
  const url = (route: string, options = {}) => `${origin}/api/${route}?${new URLSearchParams({ ...scope, ...options })}`;
  const draftUrl = url("graph-draft");
  const ids = Object.fromEntries(kinds.map((kind) => [kind, randomUUID()])) as Record<typeof kinds[number], string>;

  function editor(kind: typeof kinds[number]) {
    return url("node-editor", { node: ids[kind], mode: "draft" });
  }

  async function update(kind: typeof kinds[number], expectedRevision: number | null, settings: NodeSettings, status = 200) {
    const response = await fetch(editor(kind), {
      method: "PUT", headers, body: JSON.stringify({ settings: { expectedRevision, settings } }),
    });
    assert.equal(response.status, status, `${kind}: ${await response.text()}`);
  }

  async function reopen(kind: typeof kinds[number], revision: number, settings: NodeSettings) {
    const response = await fetch(editor(kind));
    assert.equal(response.status, 200);
    const data: NodeEditorResult = await response.json();
    assert.deepEqual(data.settings, { revision, settings }, `${kind} is read from the expected saved revision`);
    return data.settings!.settings;
  }

  try {
    const initial = await fetch(draftUrl);
    assert.equal(initial.status, 200);
    const existing = await initial.json() as SavedDraft | null;
    const newNodes = kinds.map((name, index) => ({
      id: ids[name],
      type: draftBlocks.find((block) => block.name === name)!.id,
      label: `Test ${name}`, x: index * 25, y: 50,
    }));
    const document: DraftDocument = {
      nodes: [...(existing?.document.nodes ?? []), ...newNodes],
      edges: [...(existing?.document.edges ?? []),
        { id: randomUUID(), source: ids.Dashboard, target: ids.Compute },
        { id: randomUUID(), source: ids.Dashboard, target: ids.Metrics },
        { id: randomUUID(), source: ids.Dashboard, target: ids.Tracer }],
    };
    const draft = await fetch(draftUrl, {
      method: "PUT", headers, body: JSON.stringify({ expectedRevision: existing?.revision ?? null, document }),
    });
    assert.equal(draft.status, 200, draft.ok ? "" : await draft.text());

    const metric = { name: "RequestsOK", unit: "Count", dimensions: ["Region", "Operation"] };
    const metrics = { definitions: [metric] };
    await update("Metrics", null, { definitions: [metric, metric] }, 422);
    await update("Metrics", null, { definitions: [{ ...metric, dimensions: ["Region", "Region"] }] }, 422);
    await update("Metrics", null, metrics);
    assert.deepEqual(readMetrics(await reopen("Metrics", 1, metrics)), [metric]);

    const logger = { level: "error", contextFields: ["requestId"] };
    await update("Logger", null, { level: "arbitrary" }, 422);
    await update("Logger", null, { level: "error", contextFields: ["authorization"] }, 422);
    await update("Logger", null, logger);
    const logging = readLogSettings(await reopen("Logger", 1, logger));
    const [record] = filteredSampleLogs(logging.level, logging.fields, "", "");
    assert.equal(record.level, "error");
    assert.deepEqual(record.context, { requestId: "sample-2", headers: { authorization: "[redacted]" } });

    await update("Tracer", null, { enabled: "false" }, 422);
    await update("Tracer", null, { enabled: false });
    await reopen("Tracer", 1, { enabled: false });

    const graph: DashboardWidget = { id: randomUUID(), title: "Configured metric", type: "chart",
      width: 1, metric: metric.name, metricNodeId: ids.Metrics, computeId: ids.Compute };
    const table: DashboardWidget = { id: randomUUID(), title: "Status summary", type: "table",
      width: 1, metric: "", computeId: "" };
    await update("Dashboard", null, { widgets: [{ ...graph, width: 3 }] }, 422);
    await update("Dashboard", null, { widgets: [{ ...graph, metric: "" }] }, 422);
    await update("Dashboard", null, { widgets: [{ ...graph, metric: "NeverDefined" }] }, 422);
    await update("Dashboard", null, { widgets: [graph, table] });
    const layout = { widgets: moveWidget([{ ...graph, width: 2 }, table], table.id, 0) };
    await update("Dashboard", 1, layout);
    await update("Dashboard", 1, { widgets: [] }, 409);
    assert.deepEqual(readWidgets(await reopen("Dashboard", 2, layout)).map(({ id, width }) => [id, width]),
      [[table.id, 1], [graph.id, 2]]);

    await update("Metrics", 1, { definitions: [] });
    await reopen("Metrics", 2, { definitions: [] });
    const resizedMissingMetric = { widgets: [{ ...graph, width: 2, title: "Retained missing metric" }, table] };
    await update("Dashboard", 2, resizedMissingMetric);
    await update("Dashboard", 3, { widgets: [resizedMissingMetric.widgets[0], { ...table,
      metric: metric.name, metricNodeId: ids.Metrics,
    }] }, 422);
    await update("Dashboard", 3, { widgets: [{ ...resizedMissingMetric.widgets[0], metric: "NeverDefined" }, table] }, 422);
    await reopen("Dashboard", 3, resizedMissingMetric);

    const base = { key: "feature.tuning", description: "Demo setting" };
    await update("AppSetting", null, { valueType: "string", value: "blue" }, 422);
    await update("AppSetting", null, { ...base, valueType: "number", value: "2" }, 422);
    await update("AppSetting", null, { ...base, valueType: "json", value: '{"password":"example-invalid-value"}' }, 422);
    const values = [
      ["string", "", "green"],
      ["number", 4, 0],
      ["boolean", true, false],
      ["json", '{"boost":2}', '[0,false]'],
    ] as const;
    for (const [index, [valueType, value, override]] of values.entries()) {
      const setting = { ...base, valueType, value, overrides: [{ environment: "preview", value: override }] };
      await update("AppSetting", index || null, setting);
      const projected = projectSettingDesign(await reopen("AppSetting", index + 1, setting), "preview");
      assert.equal(projected.environmentOverride, true);
      assert.equal(projected.environmentValue, override);
      assert.equal(projected.defaultValue, value);
    }

    const ref = "arn:aws:secretsmanager:us-east-1:111122223333:secret:fixture-reference-AbCdEf";
    const secret = { mode: "existing", providerRef: ref, allowRuntimeWrite: false };
    await update("Secret", null, { ...secret, value: "must-not-persist" }, 422);
    await update("Secret", null, { ...secret, providerRef: "must-not-persist" }, 422);
    await update("Secret", null, secret);
    await reopen("Secret", 1, secret);
    console.log("Observability and Configuration HTTP validation, save, reopen, and saved projections passed for all six editors.");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await handler.close();
  }
}
