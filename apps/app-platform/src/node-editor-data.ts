import { isDraftLabel, isDraftRevision, isRecord } from "./draft-data.ts";

export type NodeSettingValue = string | number | boolean | null | NodeSettingValue[] | NodeSettings;
export type NodeSettings = { [key: string]: NodeSettingValue };
export type NodeEditorIdentity = { nodeId: string; blockType: string; logicalKey: string };

export type SavedNodeName = { revision: number; displayName: string };
export type SavedNodeSettings = { revision: number; settings: NodeSettings };
export type SavedStackTemplate = { revision: number; content: string };
export type NodeEditorRecord = { name: SavedNodeName | null; settings: SavedNodeSettings | null };
export type NodeNameSave = { expectedRevision: number | null; displayName: string };
export type NodeSettingsSave = { expectedRevision: number | null; settings: NodeSettings };
export type StackTemplateSave = { expectedRevision: number | null; content: string };

export const nodeEditorBodyLimit = 262144;
const templateLimit = 131072;
const settingsLimit = 32768;

export function draftNodeKey(nodeId: string): string {
  return `draft:${nodeId}`;
}

export function boundNodeKey(kind: string, bindingId: string): string {
  return `bound:${kind}:${bindingId}`;
}

export function mappedNodeKey(kind: string, logicalId: string): string {
  return `mapped:${kind}:${logicalId}`;
}

function isExpectedRevision(value: unknown): value is number | null {
  return value === null || (isDraftRevision(value) && value < 2147483647);
}

export function parseNodeNameSave(value: unknown): NodeNameSave | null {
  if (!isRecord(value, ["expectedRevision", "displayName"]) || !isExpectedRevision(value.expectedRevision)
      || typeof value.displayName !== "string") return null;
  const displayName = value.displayName.trim();
  return isDraftLabel(displayName) && !/[\uD800-\uDFFF]/u.test(displayName)
    ? { expectedRevision: value.expectedRevision, displayName } : null;
}

function isSettingMap(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

const unsafeSettingKey = /^(?:__proto__|prototype|constructor|access[_-]?key(?:[_-]?id)?|secret(?:[_-]?access[_-]?key|[_-]?value)?|private[_-]?key|api[_-]?key|password|token|credentials?)$/i;

function isSettingValue(value: unknown, depth: number): value is NodeSettingValue {
  if (depth > 8) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  // The Unicode flag makes the surrogate range match only unpaired code units.
  if (typeof value === "string") return value.length <= 12000 && !/[\u0000\uD800-\uDFFF]/u.test(value);
  if (Array.isArray(value)) return value.length <= 256 && value.every((item) => isSettingValue(item, depth + 1));
  if (!isSettingMap(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= 80 && entries.every(([key, child]) =>
    key.length > 0 && key.length <= 128 && !/[\u0000-\u001f\u007f\uD800-\uDFFF]/u.test(key)
    && !unsafeSettingKey.test(key) && isSettingValue(child, depth + 1));
}

export function parseNodeSettingsSave(value: unknown): NodeSettingsSave | null {
  if (!isRecord(value, ["expectedRevision", "settings"]) || !isExpectedRevision(value.expectedRevision)
      || !isSettingMap(value.settings) || !isSettingValue(value.settings, 0)
      || new TextEncoder().encode(JSON.stringify(value.settings)).byteLength > settingsLimit) return null;
  return { expectedRevision: value.expectedRevision, settings: value.settings };
}

export function parseStackTemplateSave(value: unknown): StackTemplateSave | null {
  if (!isRecord(value, ["expectedRevision", "content"]) || !isExpectedRevision(value.expectedRevision)
      || typeof value.content !== "string" || !value.content.trim() || /[\u0000\uD800-\uDFFF]/u.test(value.content)
      || new TextEncoder().encode(value.content).byteLength > templateLimit) return null;
  return { expectedRevision: value.expectedRevision, content: value.content };
}
