import type { NodeSettings } from "../../node-editor-data.ts";
import type { EditorKind } from "../contract.ts";
import { validateDurableConfig } from "./durable-config.ts";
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

function jsonObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

const messageTypes: Record<string, (value: unknown) => boolean> = {
  string: value => typeof value === "string",
  number: value => typeof value === "number" && Number.isFinite(value),
  integer: value => typeof value === "number" && Number.isInteger(value),
  boolean: value => typeof value === "boolean",
  null: value => value === null,
  object: jsonObject,
  array: Array.isArray,
};

function messageSchemaError(schema: unknown, value: unknown, path = "$", depth = 0): string | undefined {
  if (depth >= 20) return "Message schema exceeds the supported nesting depth.";
  if (typeof schema === "boolean") return schema ? undefined : `Sample message ${path} is blocked by its schema.`;
  if (!jsonObject(schema)) return `Message schema at ${path} must be an object or boolean.`;
  if (Object.hasOwn(schema, "type")) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.length || !types.every((type): type is string => typeof type === "string" && Object.hasOwn(messageTypes, type))) {
      return `Message schema at ${path} has an unsupported JSON type.`;
    }
    if (!types.some(type => messageTypes[type](value))) return `Sample message ${path} must be ${types.join(" or ")}.`;
  }
  if (jsonObject(value)) {
    const required = schema.required;
    if (Object.hasOwn(schema, "required")) {
      if (!Array.isArray(required) || !required.every(name => typeof name === "string")) {
        return `Message schema at ${path} must list required fields by name.`;
      }
      const absent = required.find(name => !Object.hasOwn(value, name));
      if (absent !== undefined) return `Sample message ${path} is missing required field ${absent}.`;
    }
    if (Object.hasOwn(schema, "properties")) {
      if (!jsonObject(schema.properties)) return `Message schema properties at ${path} must be an object.`;
      for (const [name, field] of Object.entries(schema.properties)) {
        if (!Object.hasOwn(value, name)) continue;
        const error = messageSchemaError(field, value[name], `${path}.${name}`, depth + 1);
        if (error) return error;
      }
    }
  }
  if (Array.isArray(value) && Object.hasOwn(schema, "items")) {
    for (const [index, item] of value.entries()) {
      const error = messageSchemaError(schema.items, item, `${path}[${index}]`, depth + 1);
      if (error) return error;
    }
  }
}

function validateRealtimeMessage(schema: string, example: string): string | undefined {
  const invalid = jsonError(schema, "Message schema", true) ?? jsonError(example, "Sample message");
  if (invalid || !schema.trim() || !example.trim()) return invalid;
  return messageSchemaError(JSON.parse(schema), JSON.parse(example));
}

type FieldType = "string" | "number" | "boolean" | "object";
const runtimeFields: Partial<Record<EditorKind, Record<string, FieldType>>> = {
  Compute: { runtime: "string", handlerPath: "string", handlerExport: "string", sourceBindings: "object", durableConfig: "object" },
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
    const runtime = stringSetting(settings, "runtime", "serverless");
    if (!["serverless", "container", "durable"].includes(runtime)) return "Choose a supported compute runtime.";
    if (runtime === "durable") {
      const issue = validateDurableConfig(settings.durableConfig);
      if (issue) return issue;
    } else if (Object.hasOwn(settings, "durableConfig")) {
      return "Durable execution settings require the Lambda Durable Functions runtime.";
    }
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
    return validateRealtimeMessage(stringSetting(settings, "messageSchema"), stringSetting(settings, "messageExample"));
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
