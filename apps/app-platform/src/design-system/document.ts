export const designSystemLimit = 131_072;
const maxRevision = 2_147_483_647;
export const componentKinds = ["Heading", "Text", "Input", "Button", "Table", "Checkbox"] as const;
export const tokenKinds = ["color", "spacing", "font"] as const;
export const fontChoices = ["system", "serif", "mono"] as const;

export type ComponentKind = typeof componentKinds[number];
export type TokenKind = typeof tokenKinds[number];
export type DesignToken = { id: string; name: string; kind: TokenKind; value: string };
export type DesignComponent = {
  id: string;
  name: string;
  kind: ComponentKind;
  props: Record<string, string | boolean>;
  styles: Partial<Record<TokenKind, string>>;
};
export type DesignSlot = { id: string; componentId: string };
export type DesignPort = {
  id: string;
  name: string;
  slotId: string;
  kind: "input" | "action";
  port: string;
  required: boolean;
};
export type DesignLayout = {
  id: string;
  name: string;
  direction: "stack" | "columns";
  slots: DesignSlot[];
  ports: DesignPort[];
};
export type DesignSystemDocument = { version: 1; tokens: DesignToken[]; components: DesignComponent[]; layouts: DesignLayout[] };
export type DesignSystemRevision = { revision: number; document: DesignSystemDocument };
export type DesignSystemSave = { expectedRevision: number | null; document: DesignSystemDocument };

const primitiveProps = {
  Heading: { text: "string" },
  Text: { text: "string" },
  Input: { label: "string", placeholder: "string", value: "string" },
  Button: { label: "string" },
  Table: { label: "string" },
  Checkbox: { label: "string", checked: "boolean" },
} as const satisfies Record<ComponentKind, Record<string, "string" | "boolean">>;

const eventPorts = {
  Heading: [],
  Text: [],
  Input: ["input", "enter"],
  Button: ["click"],
  Table: [],
  Checkbox: ["change"],
} as const;

export const labels: Record<ComponentKind, string> = {
  Heading: "Heading", Text: "Text", Input: "Text input", Button: "Button", Table: "Results table", Checkbox: "Checkbox",
};

export const emptyDesignSystem: DesignSystemDocument = { version: 1, tokens: [], components: [], layouts: [] };

export function synthesizeComponent(kind: ComponentKind, id: string): DesignComponent {
  const props = kind === "Input" ? { label: "Search", placeholder: "Find a customer", value: "" }
    : kind === "Checkbox" ? { label: "Remember preference", checked: false }
      : kind === "Heading" || kind === "Text" ? { text: labels[kind] } : { label: labels[kind] };
  return { id, name: labels[kind], kind, props: Object.fromEntries(Object.entries(props)) as DesignComponent["props"], styles: {} };
}

export function componentProps(kind: ComponentKind): Record<string, "string" | "boolean"> {
  return primitiveProps[kind];
}

export function componentInputs(kind: ComponentKind) {
  return kind === "Table" ? ["label", "rows"] : Object.keys(primitiveProps[kind]);
}

export function componentActions(kind: ComponentKind): readonly string[] {
  return eventPorts[kind];
}

export function records(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;
}

export function hasShape(value: unknown, required: string[], optional: string[] = []): value is Record<string, unknown> {
  return records(value) && required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}

export function designId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z\d][a-z\d_-]{0,63}$/i.test(value);
}

export function safeText(value: unknown, size: number): value is string {
  return typeof value === "string" && value.length <= size && !/[\u0000\uD800-\uDFFF]/u.test(value);
}

export function displayLabel(value: unknown): value is string {
  return safeText(value, 100) && !!value.trim() && !/[\u0000-\u001F\u007F]/.test(value);
}

export function designRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= maxRevision;
}

function list<T>(value: unknown, max: number, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.length <= max && value.every(check);
}

export function uniqueIds(items: { id: string }[]) {
  return new Set(items.map(({ id }) => id)).size === items.length;
}

function oneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && values.some((item) => item === value);
}

function isToken(value: unknown): value is DesignToken {
  if (!hasShape(value, ["id", "name", "kind", "value"]) || !designId(value.id) || !displayLabel(value.name) || typeof value.value !== "string") return false;
  if (value.kind === "color") return /^#[0-9a-f]{6}$/i.test(value.value);
  if (value.kind === "spacing") return /^(?:0|[1-9]\d?)$/.test(value.value);
  return value.kind === "font" && oneOf(fontChoices, value.value);
}

function isComponent(value: unknown): value is DesignComponent {
  if (!hasShape(value, ["id", "name", "kind", "props", "styles"]) || !designId(value.id) || !displayLabel(value.name) ||
    !oneOf(componentKinds, value.kind) || !records(value.props) || !records(value.styles)) return false;
  const fields = componentProps(value.kind);
  return Object.entries(value.props).every(([key, item]) => Object.hasOwn(fields, key) &&
    (fields[key] === "boolean" ? typeof item === "boolean" : safeText(item, 400))) &&
    Object.entries(value.styles).every(([key, item]) => oneOf(tokenKinds, key) && designId(item));
}

function isSlot(value: unknown): value is DesignSlot {
  return hasShape(value, ["id", "componentId"]) && designId(value.id) && designId(value.componentId);
}

function isPort(value: unknown): value is DesignPort {
  return hasShape(value, ["id", "name", "slotId", "kind", "port", "required"]) &&
    designId(value.id) && displayLabel(value.name) && designId(value.slotId) && designId(value.port) &&
    (value.kind === "input" || value.kind === "action") && typeof value.required === "boolean";
}

function isLayout(value: unknown): value is DesignLayout {
  return hasShape(value, ["id", "name", "direction", "slots", "ports"]) && designId(value.id) &&
    displayLabel(value.name) && (value.direction === "stack" || value.direction === "columns") &&
    list(value.slots, 24, isSlot) && uniqueIds(value.slots) && list(value.ports, 32, isPort) && uniqueIds(value.ports);
}

export function parseDesignSystemDocument(value: unknown): DesignSystemDocument | null {
  if (!hasShape(value, ["version", "tokens", "components", "layouts"]) || value.version !== 1 ||
    !list(value.tokens, 48, isToken) || !list(value.components, 36, isComponent) || !list(value.layouts, 18, isLayout) ||
    !uniqueIds(value.tokens) || !uniqueIds(value.components) || !uniqueIds(value.layouts)) return null;
  const tokens = value.tokens;
  if (!value.components.every((component) => Object.entries(component.styles).every(([kind, id]) =>
    tokens.some((token) => token.kind === kind && token.id === id)))) return null;
  const components = new Map(value.components.map((component) => [component.id, component]));
  for (const layout of value.layouts) {
    if (!layout.slots.every((slot) => components.has(slot.componentId))) return null;
    const slots = new Map(layout.slots.map((slot) => [slot.id, components.get(slot.componentId)!]));
    const ports = new Set<string>();
    for (const port of layout.ports) {
      const slot = slots.get(port.slotId);
      const ref = JSON.stringify([port.slotId, port.kind, port.port]);
      if (!slot || ports.has(ref) || !(port.kind === "input" ? componentInputs(slot.kind) : componentActions(slot.kind)).includes(port.port)) return null;
      ports.add(ref);
    }
  }
  return new TextEncoder().encode(JSON.stringify(value)).byteLength <= designSystemLimit ? {
    version: 1, tokens: value.tokens, components: value.components, layouts: value.layouts,
  } : null;
}

export function parseDesignSystemSave(value: unknown): DesignSystemSave | null {
  if (!hasShape(value, ["expectedRevision", "document"]) ||
    (value.expectedRevision !== null && (!designRevision(value.expectedRevision) || value.expectedRevision === maxRevision))) return null;
  const document = parseDesignSystemDocument(value.document);
  return document && { expectedRevision: value.expectedRevision, document };
}

export const directoryDesign: DesignSystemDocument = {
  version: 1,
  tokens: [
    { id: "primary", name: "Accent", kind: "color", value: "#206ce1" },
    { id: "control-gap", name: "Control spacing", kind: "spacing", value: "10" },
    { id: "body-font", name: "Interface font", kind: "font", value: "system" },
  ],
  components: [
    { id: "directory-heading", name: "Directory heading", kind: "Heading", props: { text: "Customer Directory" }, styles: { font: "body-font" } },
    { id: "directory-query", name: "Search input", kind: "Input", props: { label: "Search", placeholder: "Customer name" }, styles: { spacing: "control-gap" } },
    { id: "directory-search", name: "Search action", kind: "Button", props: { label: "Search" }, styles: { color: "primary", spacing: "control-gap" } },
    { id: "directory-preference", name: "Remember search", kind: "Checkbox", props: { label: "Remember search" }, styles: {} },
    { id: "directory-results", name: "Directory results", kind: "Table", props: { label: "Customers" }, styles: {} },
  ],
  layouts: [{
    id: "customer-directory", name: "Customer Directory", direction: "stack",
    slots: [
      { id: "heading", componentId: "directory-heading" }, { id: "query", componentId: "directory-query" },
      { id: "search", componentId: "directory-search" }, { id: "preference", componentId: "directory-preference" },
      { id: "results", componentId: "directory-results" },
    ],
    ports: [
      { id: "query-input", name: "Search text", slotId: "query", kind: "action", port: "input", required: false },
      { id: "search-action", name: "Search", slotId: "search", kind: "action", port: "click", required: true },
      { id: "result-rows", name: "Customer rows", slotId: "results", kind: "input", port: "rows", required: true },
      { id: "remember-value", name: "Remember search value", slotId: "preference", kind: "input", port: "checked", required: false },
      { id: "remember-action", name: "Remember search", slotId: "preference", kind: "action", port: "change", required: false },
    ],
  }],
};
