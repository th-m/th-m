import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { NodeTarget } from "../src/node-inspection";
import type { NodeSettings } from "../src/node-editor-data";
import { secretReference, secretReferenceInput } from "../src/node-editors/data-services/config-data";
import { AppSettingEditor, SecretSettings } from "../src/node-editors/data-services/configuration";
import { DashboardLayout } from "../src/node-editors/observability/dashboard";
import { filteredSampleLogs, sampleMetricTimes } from "../src/node-editors/observability/examples";
import { LoggerEvents, MetricsCharts } from "../src/node-editors/observability/signals";
import { TraceWaterfall } from "../src/node-editors/observability/tracing";
import {
  isObservabilityKind, moveWidget, readMetrics, readWidgets, redactLogRecord, validateObservability,
} from "../src/node-editors/observability/settings";
import type { DashboardWidget } from "../src/node-editors/observability/settings";

const dashboard: NodeTarget = {
  id: "10000000-0000-4000-8000-000000000001",
  blockType: "dashboard",
  type: "Dashboard",
  name: "Demo dashboard",
  tone: "neutral",
  inputs: [],
  outputs: [],
};

const first: DashboardWidget = {
  id: "10000000-0000-4000-8000-000000000002",
  title: "Metric preview",
  type: "chart",
  width: 1,
  metric: "RequestCount",
  computeId: "",
};
const second: DashboardWidget = {
  id: "10000000-0000-4000-8000-000000000003",
  title: "Latency sample",
  type: "table",
  width: 2,
  metric: "RequestLatency",
  computeId: "",
};

function props(settings: NodeSettings = {}, edit = false) {
  return { settings, edit, changeSettings: () => undefined };
}

export function verifyObservabilityEditors() {
  for (const kind of ["Metrics", "Logger", "Tracer", "Dashboard"]) {
    assert.equal(isObservabilityKind(kind), true);
    assert.equal(validateObservability(kind, {}), undefined);
  }
  assert.equal(isObservabilityKind("Compute"), false);
  assert.equal(validateObservability("Compute", { ignored: true }), undefined);

  const definition = { name: "DocumentsLoaded", unit: "Count", dimensions: ["Region"] };
  assert.equal(validateObservability("Metrics", { definitions: [definition] }), undefined);
  assert.match(validateObservability("Metrics", { definitions: [definition, definition] }) ?? "", /unique/);
  assert.match(validateObservability("Metrics", { definitions: [{ ...definition, dimensions: ["invalid dimension"] }] }) ?? "", /dimension/);
  assert.equal(readMetrics({ definitions: [{ ...definition, name: "" }] })[0].name, "",
    "An in-progress metric field must stay visible while edited");

  assert.equal(validateObservability("Logger", { level: "warn", contextFields: ["requestId"] }), undefined);
  assert.match(validateObservability("Logger", { contextFields: ["authorization"] }) ?? "", /supported/);
  assert.match(validateObservability("Logger", { level: "critical" }) ?? "", /supported/);
  const records = filteredSampleLogs("debug", ["requestId"], "error", "");
  assert.equal(records.length, 1);
  assert.deepEqual(records[0].context, { requestId: "sample-2", headers: { authorization: "[redacted]" } });
  assert.equal(filteredSampleLogs("debug", ["requestId"], "", "synthetic bearer value").length, 0);
  assert.equal(filteredSampleLogs("error", ["requestId"], "warn", "").length, 0);
  assert.equal(sampleMetricTimes.reduce((total, time) => total + records.filter((record) => record.time === time).length, 0),
    records.length, "The time buckets and event table must count the same filtered records");
  assert.deepEqual(redactLogRecord({ detail: [{ accessToken: "private", requestId: "shown" }] }),
    { detail: [{ accessToken: "[redacted]", requestId: "shown" }] });

  assert.equal(validateObservability("Tracer", { enabled: false }), undefined);
  assert.match(validateObservability("Tracer", { enabled: "off" }) ?? "", /enabled or disabled/);
  const trace = renderToStaticMarkup(createElement(TraceWaterfall, props({ enabled: false })));
  assert.match(trace, /Tracing is disabled/);
  assert.match(trace, /Missing parent span/);
  assert.match(trace, /Sample span records/);
  const observedTrace = renderToStaticMarkup(createElement(TraceWaterfall, { ...props(), mode: "live" }));
  assert.match(observedTrace, /No observed traces/);
  assert.doesNotMatch(observedTrace, /Synthetic request trace/);

  assert.equal(validateObservability("Dashboard", { widgets: [first, second] }), undefined);
  assert.match(validateObservability("Dashboard", { widgets: [first, first] }) ?? "", /distinct IDs/);
  assert.match(validateObservability("Dashboard", { widgets: [{ ...first, width: 3 }] }) ?? "", /supported size/);
  const layout = moveWidget([first, { ...second, width: 1 }], first.id, 1);
  const saved = JSON.parse(JSON.stringify({ widgets: layout })) as NodeSettings;
  assert.deepEqual(readWidgets(saved).map(({ id, width }) => [id, width]), [[second.id, 1], [first.id, 1]]);
  assert.equal(readWidgets({ widgets: [{ ...first, title: "" }] })[0].title, "",
    "An in-progress widget title must stay visible while edited");

  const charts = renderToStaticMarkup(createElement(MetricsCharts, props()));
  assert.match(charts, /Synthetic metric points/);
  assert.match(charts, /Sample data points/);
  const observedCharts = renderToStaticMarkup(createElement(MetricsCharts, { ...props(), mode: "live" }));
  assert.match(observedCharts, /No observed metrics/);
  assert.doesNotMatch(observedCharts, /Synthetic metric points/);
  const logs = renderToStaticMarkup(createElement(LoggerEvents, props({ level: "error" })));
  assert.match(logs, /Volume by level/);
  assert.match(logs, /\[redacted\]/);
  assert.doesNotMatch(logs, /synthetic bearer value/);
  const observedLogs = renderToStaticMarkup(createElement(LoggerEvents, { ...props(), mode: "live" }));
  assert.match(observedLogs, /No observed logs/);
  assert.doesNotMatch(observedLogs, /Synthetic logs/);

  const demo = renderToStaticMarkup(createElement(DashboardLayout, { ...props(), node: dashboard }));
  assert.match(demo, /Compute health/);
  assert.match(demo, />Logs</);
  assert.doesNotMatch(demo, />Traces</);
  assert.doesNotMatch(demo, /Add widget/);
  const boundDashboard: NodeTarget = {
    ...dashboard,
    inputs: [{ id: first.id, key: "linked", name: "App trace", type: "Tracer", tone: "neutral" }],
  };
  const editable = renderToStaticMarkup(createElement(DashboardLayout, {
    ...props({ widgets: [first, second] }, true),
    node: boundDashboard,
  }));
  assert.match(editable, />Traces</);
  assert.match(editable, /Add widget/);
  assert.match(editable, /Move Metric preview earlier/);
  assert.match(editable, /Resize Latency sample/);
  const observedDashboard = renderToStaticMarkup(createElement(DashboardLayout, {
    ...props({ widgets: [first] }), node: dashboard, mode: "live",
  }));
  assert.match(observedDashboard, /No observed points/);
  assert.doesNotMatch(observedDashboard, /Preview series/);

  const appSetting = (settings: NodeSettings) => renderToStaticMarkup(createElement(AppSettingEditor, {
    ...props(settings), node: dashboard, scope: { tenant: "demo", project: "docs", environment: "preview" },
  }));
  const setting = appSetting({ key: "MaxResults", valueType: "number", value: 42, overrides: [{ environment: "preview", value: 0 }] });
  assert.match(setting, /Design value for Preview<\/dt><dd>0<\/dd>/);
  assert.match(setting, /Preview override/);
  assert.match(setting, /No runtime value recorded/);
  assert.doesNotMatch(appSetting({ key: "Invalid", valueType: "json", value: '{"password":"must-not-render"}' }), /must-not-render/);

  const arn = "arn:aws:secretsmanager:us-east-1:111122223333:secret:fixture-reference-AbCdEf";
  assert.equal(secretReferenceInput("must-not-render"), "");
  assert.equal(secretReferenceInput(` ${arn} `), arn);
  assert.deepEqual(secretReference({ mode: "existing", providerRef: arn }), { arn });
  const invalidSecret = renderToStaticMarkup(createElement(SecretSettings, {
    ...props({ mode: "existing", providerRef: "must-not-render" }), node: dashboard,
  }));
  assert.match(invalidSecret, /Invalid Secrets Manager reference/);
  assert.doesNotMatch(invalidSecret, /must-not-render/);
  console.log("Observability visualization, empty state, redaction, validation, and Dashboard layout checks passed.");
}

if (import.meta.main) verifyObservabilityEditors();
