import { parseAppGraph } from "./composer/document.ts";
import type { AppGraph } from "./composer/document.ts";
import {
  componentActions, componentInputs, designId, designRevision, displayLabel, hasShape, safeText, uniqueIds,
} from "../../design-system/document.ts";
import type { DesignComponent, DesignLayout, DesignSystemDocument, DesignToken } from "../../design-system/document.ts";
import type { NodeSettings } from "../../node-editor-data.ts";

export const uiDocumentLimit = 31_000;
export const moduleKinds = ["localStorage", "indexedDB", "http"] as const;
export type ModuleKind = typeof moduleKinds[number];
export type PreviewState = "success" | "loading" | "empty" | "error";

export type OperationPin = {
  artifactId: string;
  sha256: string;
  operationId: string;
  inputFingerprint: string;
  outputFingerprint: string;
};
export type StorageModule = { id: string; name: string; kind: "localStorage" | "indexedDB"; storageKey: string; initial: string | boolean };
export type HttpModule = { id: string; name: string; kind: "http"; source?: string; operation?: OperationPin };
export type UiModule = StorageModule | HttpModule;
export type Placement = { id: string; type: "component" | "layout"; ref: string };
export type Binding = {
  placement: string;
  slot?: string;
  kind: "input" | "action";
  port: string;
  module: string;
  member: string;
};
export type UiDocument = { version: 1; name: string; placements: Placement[]; modules: UiModule[]; bindings: Binding[] };
export type UiSettings = { document?: UiDocument; designRevision?: number; appGraph?: AppGraph };

const fingerprint = (value: unknown) => typeof value === "string" && /^[0-9a-f]{64}$/i.test(value);
const pinId = (value: unknown) => typeof value === "string" && /^[a-z\d][a-z\d_.:-]{0,199}$/i.test(value);

function isOperationPin(value: unknown): value is OperationPin {
  return hasShape(value, ["artifactId", "sha256", "operationId", "inputFingerprint", "outputFingerprint"]) &&
    pinId(value.artifactId) && pinId(value.operationId) && fingerprint(value.sha256) &&
    fingerprint(value.inputFingerprint) && fingerprint(value.outputFingerprint);
}

function isModule(value: unknown): value is UiModule {
  if (!hasShape(value, ["id", "name", "kind"], ["source", "operation", "storageKey", "initial"]) ||
    !designId(value.id) || !displayLabel(value.name)) return false;
  if (value.kind === "http") {
    return !Object.hasOwn(value, "storageKey") && !Object.hasOwn(value, "initial") &&
      (!Object.hasOwn(value, "source") || designId(value.source)) &&
      (!Object.hasOwn(value, "operation") || isOperationPin(value.operation));
  }
  return (value.kind === "localStorage" || value.kind === "indexedDB") &&
    !Object.hasOwn(value, "source") && !Object.hasOwn(value, "operation") &&
    designId(value.storageKey) && (typeof value.initial === "boolean" || safeText(value.initial, 160));
}

function isPlacement(value: unknown): value is Placement {
  return hasShape(value, ["id", "type", "ref"]) && designId(value.id) &&
    (value.type === "component" || value.type === "layout") && designId(value.ref);
}

function isBinding(value: unknown): value is Binding {
  return hasShape(value, ["placement", "kind", "port", "module", "member"], ["slot"]) &&
    designId(value.placement) && (!Object.hasOwn(value, "slot") || designId(value.slot)) &&
    (value.kind === "input" || value.kind === "action") && designId(value.port) && designId(value.module) && designId(value.member);
}

export function moduleMembers(module: UiModule, kind: Binding["kind"]): readonly string[] {
  if (module.kind === "http") return kind === "input" ? ["rows", "status", "message"] : ["run"];
  return kind === "input" ? ["value"] : ["write", "clear"];
}

export function bindingKey(binding: Pick<Binding, "placement" | "slot" | "kind" | "port">) {
  return [binding.placement, binding.slot ?? "", binding.kind, binding.port].join(":");
}

export function parseUiDocument(value: unknown): UiDocument | null {
  if (!hasShape(value, ["version", "name", "placements", "modules", "bindings"]) || value.version !== 1 ||
    !displayLabel(value.name) || !Array.isArray(value.placements) || value.placements.length > 36 ||
    !value.placements.every(isPlacement) || !uniqueIds(value.placements) ||
    !Array.isArray(value.modules) || value.modules.length > 24 || !value.modules.every(isModule) || !uniqueIds(value.modules) ||
    !Array.isArray(value.bindings) || value.bindings.length > 80 || !value.bindings.every(isBinding) ||
    new Set(value.bindings.map(bindingKey)).size !== value.bindings.length) return null;
  const placements = new Map(value.placements.map((placement) => [placement.id, placement]));
  const modules = new Map(value.modules.map((module) => [module.id, module]));
  for (const module of value.modules) {
    if (module.kind === "http" && module.source) {
      const source = modules.get(module.source);
      if (!source || source.kind === "http" || typeof source.initial !== "string") return null;
    }
  }
  for (const binding of value.bindings) {
    const placement = placements.get(binding.placement);
    const module = modules.get(binding.module);
    if (!placement || (placement.type === "layout") !== !!binding.slot || !module ||
      !moduleMembers(module, binding.kind).includes(binding.member)) return null;
  }
  return new TextEncoder().encode(JSON.stringify(value)).byteLength <= uiDocumentLimit
    ? { version: 1, name: value.name, placements: value.placements, modules: value.modules, bindings: value.bindings }
    : null;
}

export function parseUiSettings(value: unknown): UiSettings | null {
  if (!hasShape(value, [], ["designRevision", "document", "appGraph"])) return null;
  if (value.designRevision !== undefined && !designRevision(value.designRevision)) return null;
  const document = value.document !== undefined ? parseUiDocument(value.document) : undefined;
  const appGraph = value.appGraph !== undefined ? parseAppGraph(value.appGraph) : undefined;
  if (appGraph === null || document === null || (!value.designRevision && document?.placements.length)) return null;
  return {
    ...(value.designRevision !== undefined && { designRevision: value.designRevision }),
    ...(document && { document }),
    ...(appGraph && { appGraph }),
  };
}

export function validateUiSettings(settings: NodeSettings) {
  return parseUiSettings(settings) ? undefined : "Check the screen name, composition, module bindings, or Design System revision.";
}

export const emptyUi: UiDocument = { version: 1, name: "Untitled screen", placements: [], modules: [], bindings: [] };

export function customerDirectoryUi(pin?: OperationPin): UiDocument {
  return {
    ...emptyUi, name: "Customer Directory",
    placements: [{ id: "directory", type: "layout", ref: "customer-directory" }],
    modules: [
      { id: "query", name: "Search text", kind: "localStorage", storageKey: "directory-query", initial: "" },
      { id: "preference", name: "Remember search", kind: "indexedDB", storageKey: "directory-remember", initial: false },
      { id: "request", name: "Search directory", kind: "http", source: "query", ...(pin && { operation: pin }) },
    ],
    bindings: [
      { placement: "directory", slot: "query", kind: "action", port: "input", module: "query", member: "write" },
      { placement: "directory", slot: "search", kind: "action", port: "click", module: "request", member: "run" },
      { placement: "directory", slot: "results", kind: "input", port: "rows", module: "request", member: "rows" },
      { placement: "directory", slot: "preference", kind: "input", port: "checked", module: "preference", member: "value" },
      { placement: "directory", slot: "preference", kind: "action", port: "change", module: "preference", member: "write" },
    ],
  };
}

export type ResolvedItem = {
  placement: string;
  slot?: string;
  component: DesignComponent;
  ports: { kind: Binding["kind"]; port: string; name: string; required: boolean }[];
};

export type ResolvedPlacement = { id: string; name: string; direction: DesignLayout["direction"]; items: ResolvedItem[] };

function standalonePorts(component: DesignComponent): ResolvedItem["ports"] {
  return [
    ...componentInputs(component.kind).map((port) => ({ kind: "input" as const, port, name: port, required: false })),
    ...componentActions(component.kind).map((port) => ({ kind: "action" as const, port, name: port, required: false })),
  ];
}

export function resolveUi(document: UiDocument, design: DesignSystemDocument) {
  const components = new Map(design.components.map((component) => [component.id, component]));
  const layouts = new Map(design.layouts.map((layout) => [layout.id, layout]));
  const issues: string[] = [];
  const groups: ResolvedPlacement[] = [];
  for (const placement of document.placements) {
    if (placement.type === "component") {
      const component = components.get(placement.ref);
      if (component) groups.push({
        id: placement.id, name: component.name, direction: "stack",
        items: [{ placement: placement.id, component, ports: standalonePorts(component) }],
      });
      else issues.push(`Component ${placement.ref} is missing.`);
      continue;
    }
    const layout = layouts.get(placement.ref);
    if (!layout) {
      issues.push(`Layout ${placement.ref} is missing.`);
      continue;
    }
    groups.push({ id: placement.id, name: layout.name, direction: layout.direction, items: layout.slots.flatMap((slot) => {
      const component = components.get(slot.componentId);
      return component ? [{
        placement: placement.id, slot: slot.id, component,
        ports: layout.ports.filter(({ slotId }) => slot.id === slotId).map(({ kind, port, name, required }) => ({ kind, port, name, required })),
      }] : [];
    }) });
  }
  const ports = groups.flatMap(({ items }) => items.flatMap((item) => item.ports.map((port) => ({
    ...port, placement: item.placement, slot: item.slot, component: item.component,
  }))));
  const targets = new Map(ports.map((port) => [bindingKey(port), port]));
  const modules = new Map(document.modules.map((module) => [module.id, module]));
  const activeBindings = document.bindings.filter((binding) => {
    const target = targets.get(bindingKey(binding));
    const module = modules.get(binding.module);
    if (!target || !module || !moduleMembers(module, binding.kind).includes(binding.member) ||
      !compatibleBinding(module, binding.member, binding.kind, target.component.kind, target.port)) {
      issues.push(`Binding for ${binding.slot ? `${binding.slot} · ` : ""}${binding.port} needs review.`);
      return false;
    }
    return true;
  });
  const wired = new Set(activeBindings.map(bindingKey));
  for (const port of ports) {
    if (port.required && !wired.has(bindingKey(port))) issues.push(`${port.name} needs a module binding.`);
  }
  return { groups, ports, activeBindings, issues };
}

type ComponentName = DesignComponent["kind"];

export function compatibleBinding(module: UiModule, member: string, kind: Binding["kind"], component: ComponentName, port: string) {
  if (kind === "action") {
    if (module.kind === "http" || member === "clear") return true;
    if (component === "Checkbox") return typeof module.initial === "boolean";
    return typeof module.initial === "string" || component === "Button";
  }
  if (port === "rows") return module.kind === "http" && member === "rows";
  if (module.kind === "http") return port !== "checked" && member !== "rows";
  return (port === "checked") === (typeof module.initial === "boolean");
}

export function testIncompatibleBindings(document: UiDocument, design: DesignSystemDocument) {
  const resolved = resolveUi(document, design);
  return document.bindings.length !== resolved.activeBindings.length;
}

export type PreviewDocument = {
  name: string;
  groups: ResolvedPlacement[];
  tokens: DesignToken[];
  bindings: Binding[];
  modules: UiModule[];
  httpFixtures?: Record<string, "directory">;
  state: PreviewState;
};
