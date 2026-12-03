import type { NodeSettings } from "../../node-editor-data.ts";
import type { EditorKind } from "../contract.ts";
import { validateSchedule } from "./schedule.ts";

export function stringSetting(settings: NodeSettings, key: string, fallback = ""): string {
  const value = settings[key];
  return typeof value === "string" ? value : fallback;
}

export function numberSetting(settings: NodeSettings, key: string, fallback: number): number {
  const value = settings[key];
  return typeof value === "number" ? value : fallback;
}

export function booleanSetting(settings: NodeSettings, key: string, fallback = false): boolean {
  const value = settings[key];
  return typeof value === "boolean" ? value : fallback;
}

export function bindingSetting(settings: NodeSettings): Record<string, string> {
  const value = settings.sourceBindings;
  if (typeof value !== "object" || !value || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((item): item is [string, string] => typeof item[1] === "string"));
}

export const qualifiedSymbol = /^(?:[A-Za-z_$][\w$]*)(?:\.[A-Za-z_$][\w$]*)*$/;
const exportedSymbol = /^[A-Za-z_$][\w$]*$/;
const graphNodeId = /^[A-Za-z0-9:_.-]{1,128}$/;
const routeDestinations = ["static", "server-rendered", "backend"] as const;

export function safeProjectPath(path: string): boolean {
  return path.length > 0 && path.length <= 240 && path.split("/").every(part =>
    /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part) && !["node_modules", "dist", "secrets"].includes(part));
}

export function safeHandlerPath(path: string): boolean {
  return safeProjectPath(path) && /\.[cm]?ts$/.test(path) && !/\.d\.[cm]?ts$/.test(path);
}

type HostRoute = { path: string; destination: typeof routeDestinations[number] };

export function parseHostRoutes(text: string): HostRoute[] {
  const lines = text.split("\n").filter(line => line.trim());
  if (text.length > 12_000 || lines.length > 100) throw new Error("Use at most 100 route declarations.");
  const seen = new Set<string>();
  return lines.map((line) => {
    const [path, destination, ...rest] = line.split("->").map(token => token.trim());
    const segments = path.slice(1).replace(/\/$/, "").split("/");
    const valid = path.length <= 256 && path.startsWith("/") && (path === "/" ||
      segments.every((segment) => segment.length <= 80 && /^[A-Za-z0-9_.*:[\]-]+$/.test(segment) && !segment.includes("..")));
    if (!valid || rest.length || !routeDestinations.includes(destination as HostRoute["destination"])) {
      throw new Error("Use one route per line, such as /docs -> static.");
    }
    const normalized = path.length > 1 ? path.replace(/\/$/, "") : path;
    if (seen.has(normalized)) throw new Error(`Route ${normalized} is listed more than once.`);
    seen.add(normalized);
    return { path: normalized, destination: destination as HostRoute["destination"] };
  });
}

function jsonError(value: string, label: string, objectOnly = false): string | undefined {
  if (!value.trim()) return;
  try {
    const parsed = JSON.parse(value);
    if (objectOnly && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) {
      return `${label} must be a JSON object.`;
    }
  } catch {
    return `${label} must be valid JSON.`;
  }
}

type FieldType = "string" | "number" | "boolean" | "object";
const runtimeFields: Partial<Record<EditorKind, Record<string, FieldType>>> = {
  Compute: { runtime: "string", handlerPath: "string", handlerExport: "string", sourceBindings: "object" },
  Realtime: { namespace: "string", channel: "string", messageSchema: "string", messageExample: "string" },
  AsyncJob: { handlerPath: "string", payload: "string", deliveryAttempts: "number", batchSize: "number",
    batchWindow: "number", trackStatus: "boolean" },
  CronJob: { handlerPath: "string", schedule: "string", timeZone: "string", enabled: "boolean", payload: "string" },
  Hosting: { framework: "string", sourceDirectory: "string", buildCommand: "string", routeDeclarations: "string", backendNodeId: "string" },
  "CloudFormation stack": {},
};

export function validateRuntime(kind: EditorKind, settings: NodeSettings): string | undefined {
  const fields = runtimeFields[kind];
  if (!fields) return;
  for (const [name, value] of Object.entries(settings)) {
    const field = Object.hasOwn(fields, name) && fields[name];
    if (!field || typeof value !== field || (field === "object" && (!value || Array.isArray(value)))) {
      return `Unsupported ${kind} setting ${name}.`;
    }
  }
  const handler = stringSetting(settings, "handlerPath");
  if (handler && !safeHandlerPath(handler)) return "Choose a relative TypeScript file in the bound Nx project.";
  if (kind === "Compute") {
    if (!["serverless", "container"].includes(stringSetting(settings, "runtime", "serverless"))) return "Choose a supported compute runtime.";
    const handlerExport = stringSetting(settings, "handlerExport");
    if (handlerExport && !exportedSymbol.test(handlerExport)) return "Choose a valid TypeScript handler export.";
    for (const [symbol, target] of Object.entries(settings.sourceBindings ?? {})) {
      if (!qualifiedSymbol.test(symbol) || typeof target !== "string" || !graphNodeId.test(target)) {
        return "Each source binding needs a TypeScript symbol and a connected node.";
      }
    }
  }
  if (kind === "Realtime") {
    for (const key of ["namespace", "channel"]) {
      const value = stringSetting(settings, key);
      if (value && !/^[A-Za-z0-9_./-]{1,128}$/.test(value)) return "Use a supported namespace or channel name.";
    }
    return jsonError(stringSetting(settings, "messageSchema"), "Message schema", true)
      ?? jsonError(stringSetting(settings, "messageExample"), "Sample message");
  }
  if (kind === "AsyncJob") {
    const ranges = [["deliveryAttempts", 1, 1000], ["batchSize", 1, 10_000], ["batchWindow", 0, 300]] as const;
    for (const [key, low, high] of ranges) {
      const value = numberSetting(settings, key, low);
      if (!Number.isInteger(value) || value < low || value > high) return `Enter ${key} between ${low} and ${high}.`;
    }
    if (numberSetting(settings, "batchSize", 10) > 10 && numberSetting(settings, "batchWindow", 5) < 1) {
      return "Batch sizes over 10 require a batching window of at least one second.";
    }
    return jsonError(stringSetting(settings, "payload"), "Sample payload");
  }
  if (kind === "CronJob") {
    const schedule = stringSetting(settings, "schedule");
    const timeZone = stringSetting(settings, "timeZone", "UTC");
    if (schedule) {
      const error = validateSchedule(schedule, timeZone);
      if (error) return error;
    } else if (Object.hasOwn(settings, "schedule")) return "Enter a repeat schedule.";
    try { new Intl.DateTimeFormat("en-GB", { timeZone }); }
    catch { return "Choose a valid IANA time zone."; }
    return jsonError(stringSetting(settings, "payload"), "Sample payload");
  }
  if (kind === "Hosting") {
    const path = stringSetting(settings, "sourceDirectory");
    if (path && path !== "." && !safeProjectPath(path)) return "Choose a relative source directory in the bound project.";
    const backend = stringSetting(settings, "backendNodeId");
    if (backend && !graphNodeId.test(backend)) return "Choose a connected backend.";
    try { parseHostRoutes(stringSetting(settings, "routeDeclarations")); }
    catch (error) { return error instanceof Error ? error.message : "Choose valid route declarations."; }
  }
}
