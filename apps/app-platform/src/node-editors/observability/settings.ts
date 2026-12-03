import { isId, isRecord } from "../../draft-data.ts";
import type { NodeSettings, NodeSettingValue } from "../../node-editor-data.ts";

const kinds = ["Metrics", "Logger", "Tracer", "Dashboard"] as const;

export type ObservabilityKind = typeof kinds[number];
export type MetricDefinition = NodeSettings & { name: string; unit: MetricUnit; dimensions: string[] };
export type DashboardWidget = NodeSettings & {
  id: string;
  title: string;
  type: "chart" | "table";
  width: 1 | 2;
  metric: string;
  metricNodeId?: string;
  computeId: string;
};

export const metricUnits = ["Count", "Milliseconds", "Seconds", "Bytes", "Percent", "None"] as const;
export type MetricUnit = typeof metricUnits[number];
export const logLevels = ["debug", "info", "warn", "error"] as const;
export type LogLevel = typeof logLevels[number];
export const logContextFields = ["requestId", "traceId", "service"] as const;
export const maxMetricDefinitions = 16;
export const maxDimensions = 10;
export const maxWidgets = 12;
const metricName = /^[A-Za-z][A-Za-z0-9_.-]{0,95}$/;
const dimensionName = /^[A-Za-z][A-Za-z0-9_.-]{0,47}$/;

export function isObservabilityKind(kind: string): kind is ObservabilityKind {
  return kinds.some((entry) => entry === kind);
}

function stringFrom<T extends string>(value: unknown, options: readonly T[]): value is T {
  return options.some((option) => option === value);
}

function isMetricDraft(value: unknown): value is MetricDefinition {
  return isRecord(value, ["name", "unit", "dimensions"])
    && typeof value.name === "string"
    && stringFrom(value.unit, metricUnits)
    && Array.isArray(value.dimensions) && value.dimensions.every((field: unknown) => typeof field === "string");
}

function isMetricDefinition(value: unknown): value is MetricDefinition {
  return isMetricDraft(value) && metricName.test(value.name)
    && value.dimensions.length <= maxDimensions && value.dimensions.every((field) => dimensionName.test(field))
    && new Set(value.dimensions).size === value.dimensions.length;
}

function isWidgetDraft(value: unknown): value is DashboardWidget {
  const fields = ["id", "title", "type", "width", "metric", "computeId"];
  return (isRecord(value, fields) || isRecord(value, [...fields, "metricNodeId"]))
    && isId(value.id) && typeof value.title === "string"
    && (value.type === "chart" || value.type === "table") && (value.width === 1 || value.width === 2)
    && typeof value.metric === "string"
    && (value.metricNodeId === undefined || value.metricNodeId === "" || isId(value.metricNodeId))
    && (value.computeId === "" || isId(value.computeId));
}

function isDashboardWidget(value: unknown): value is DashboardWidget {
  return isWidgetDraft(value) && value.title.trim().length > 0 && value.title.length <= 96
    && (value.metric === "" ? !value.metricNodeId : metricName.test(value.metric));
}

export function readMetrics(settings: NodeSettings) {
  return Array.isArray(settings.definitions) ? settings.definitions.filter(isMetricDraft) : [];
}

export function readWidgets(settings: NodeSettings) {
  return Array.isArray(settings.widgets) ? settings.widgets.filter(isWidgetDraft) : [];
}

export function readLogSettings(settings: NodeSettings) {
  const level = stringFrom(settings.level, logLevels) ? settings.level : "info";
  const fields = Array.isArray(settings.contextFields)
    ? settings.contextFields.filter((field): field is typeof logContextFields[number] => stringFrom(field, logContextFields))
    : [...logContextFields];
  return { level, fields };
}

export function moveWidget(widgets: DashboardWidget[], id: string, destination: number): DashboardWidget[] {
  const from = widgets.findIndex((widget) => widget.id === id);
  if (from < 0 || destination < 0 || destination >= widgets.length || from === destination) return widgets;
  const reordered = [...widgets];
  const [widget] = reordered.splice(from, 1);
  reordered.splice(destination, 0, widget);
  return reordered;
}

export function validateObservability(kind: string, settings: NodeSettings): string | undefined {
  if (!isObservabilityKind(kind)) return undefined;
  const allowed = { Metrics: ["definitions"], Logger: ["level", "contextFields"], Tracer: ["enabled"], Dashboard: ["widgets"] }[kind];
  if (Object.keys(settings).some((key) => !allowed.includes(key))) return "A setting is not supported by this observability editor.";

  if (kind === "Metrics" && settings.definitions !== undefined) {
    const definitions = settings.definitions;
    if (!Array.isArray(definitions) || definitions.length > maxMetricDefinitions || !definitions.every(isMetricDefinition)) {
      return "Check the metric name, unit, and dimension names. Each metric supports up to ten distinct dimensions.";
    }
    if (new Set(definitions.map(({ name }) => name)).size !== definitions.length) return "Metric names must be unique.";
  }

  if (kind === "Logger") {
    if (settings.level !== undefined && !stringFrom(settings.level, logLevels)) return "Choose a supported log level.";
    const fields = settings.contextFields;
    if (fields !== undefined && (!Array.isArray(fields) || !fields.every((field) => stringFrom(field, logContextFields))
        || new Set(fields).size !== fields.length)) return "Choose distinct, supported context fields.";
  }

  if (kind === "Tracer" && settings.enabled !== undefined && typeof settings.enabled !== "boolean") {
    return "Tracing must be enabled or disabled.";
  }

  if (kind === "Dashboard" && settings.widgets !== undefined) {
    const widgets = settings.widgets;
    if (!Array.isArray(widgets) || widgets.length > maxWidgets || !widgets.every(isDashboardWidget)) {
      return "Each Dashboard widget needs a title, supported size and display type, and a valid metric or Compute reference.";
    }
    if (new Set(widgets.map(({ id }) => id)).size !== widgets.length) return "Dashboard widgets must have distinct IDs.";
  }
  return undefined;
}

const hiddenContext = /authorization|authentication|credential|password|passwd|cookie|token|secret|(?:api|access|private)[_-]?key/i;

export function redactLogRecord(record: NodeSettingValue): NodeSettingValue {
  if (Array.isArray(record)) return record.map(redactLogRecord);
  if (record !== null && typeof record === "object") {
    return Object.fromEntries(Object.entries(record).map(([key, value]) =>
      [key, hiddenContext.test(key) ? "[redacted]" : redactLogRecord(value)]));
  }
  return record;
}
