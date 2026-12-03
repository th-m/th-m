import type { NodeSettings } from "../../node-editor-data";
import { logLevels, redactLogRecord } from "./settings";
import type { LogLevel, MetricUnit } from "./settings";

type SampleMetric = { unit: MetricUnit; series: Record<string, number[]> };
export const sampleMetrics: Record<string, SampleMetric> = {
  RequestCount: { unit: "Count", series: { "All operations": [38, 56, 42, 66, 61, 82], "List documents": [18, 29, 22, 29, 36, 44],
    "Read document": [20, 27, 20, 37, 25, 38] } },
  RequestLatency: { unit: "Milliseconds", series: { "All operations": [87, 103, 93, 91, 116, 101],
    "List documents": [84, 100, 89, 82, 104, 92], "Read document": [90, 106, 97, 100, 128, 110] } },
};

export const sampleMetricTimes = ["09:00", "09:05", "09:10", "09:15", "09:20", "09:25"];

export type LogEntry = { id: string; time: string; level: LogLevel; message: string; context: NodeSettings };

const sampleLogs: LogEntry[] = [
  { id: "one", time: "09:00", level: "info", message: "Request started", context: { service: "docs", requestId: "sample-1" } },
  { id: "two", time: "09:00", level: "debug", message: "Parsed route parameters", context: { service: "docs", requestId: "sample-1" } },
  { id: "three", time: "09:05", level: "info", message: "Document returned", context: { traceId: "sample-trace-1", requestId: "sample-1" } },
  { id: "four", time: "09:10", level: "warn", message: "Cache lookup timed out", context: { service: "docs", requestId: "sample-2" } },
  { id: "five", time: "09:10", level: "error", message: "Request failed", context: {
    requestId: "sample-2", traceId: "sample-trace-2", headers: { authorization: "synthetic bearer value" },
  } },
  { id: "six", time: "09:15", level: "info", message: "Request started", context: { service: "docs", requestId: "sample-3" } },
  { id: "seven", time: "09:20", level: "info", message: "Document returned", context: { service: "docs", traceId: "sample-trace-3" } },
  { id: "eight", time: "09:25", level: "warn", message: "Cache used fallback", context: { service: "docs", requestId: "sample-3" } },
];

export function filteredSampleLogs(level: LogLevel, fields: string[], filter: LogLevel | "", search: string): LogEntry[] {
  const query = search.trim().toLowerCase();
  return sampleLogs.flatMap((entry) => {
    if (logLevels.indexOf(entry.level) < logLevels.indexOf(level) || (filter && filter !== entry.level)) return [];
    const context = Object.fromEntries(Object.entries(entry.context).filter(([key]) => fields.includes(key) || key === "headers"));
    const redacted = redactLogRecord(context) as NodeSettings;
    if (query && !`${entry.time} ${entry.level} ${entry.message} ${JSON.stringify(redacted)}`.toLowerCase().includes(query)) return [];
    return [{ ...entry, context: redacted }];
  });
}

export const sampleSpans = [
  { id: "root", parent: null, name: "GET /documents", start: 0, duration: 310, status: "OK" },
  { id: "handler", parent: "root", name: "List documents handler", start: 18, duration: 266, status: "OK" },
  { id: "query", parent: "handler", name: "Query document metadata", start: 48, duration: 120, status: "OK" },
  { id: "format", parent: "handler", name: "Format response", start: 186, duration: 72, status: "OK" },
  { id: "cache", parent: "missing", name: "Read cached metadata", start: 64, duration: 49, status: "Partial" },
] as const;
