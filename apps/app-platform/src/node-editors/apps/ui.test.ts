import { expect, test } from "bun:test";
import { previewSource } from "../../design-system/preview";
import { directoryDesign, parseDesignSystemDocument, parseDesignSystemSave } from "../../design-system/document";
import { parseNodeSettingsSave } from "../../node-editor-data";
import { contractIssue, httpFixture, sameOperationPin } from "./ui-modules";
import type { ApiArtifactDetail } from "./api-data";
import { customerDirectoryUi, parseUiSettings, resolveUi } from "./ui-document";
import type { OperationPin } from "./ui-document";

const pin = {
  artifactId: "sample-directory", operationId: "listDirectoryEntries", sha256: "a".repeat(64),
  inputFingerprint: "b".repeat(64), outputFingerprint: "c".repeat(64),
} satisfies OperationPin;

test("Design System validates tokens, shared components, and reusable layout bindings", () => {
  expect(parseDesignSystemDocument(directoryDesign)).toEqual(directoryDesign);
  expect(parseDesignSystemSave({ expectedRevision: 1, document: directoryDesign })).not.toBeNull();
  expect(parseDesignSystemDocument({ ...directoryDesign, tokens: [
    { id: "primary", name: "Invalid", kind: "color", value: "url(https://example.com)" },
  ] })).toBeNull();
  expect(parseDesignSystemDocument({ ...directoryDesign, components: directoryDesign.components.slice(0, -1) })).toBeNull();
  const [layout] = directoryDesign.layouts;
  expect(parseDesignSystemDocument({ ...directoryDesign, layouts: [{
    ...layout, ports: [...layout.ports, { id: "obsolete", name: "Removed", slotId: "search", kind: "input", port: "nope", required: false }],
  }] })).toBeNull();
});

test("the screen stays pinned and candidate layout changes surface broken or missing bindings", () => {
  const document = customerDirectoryUi(pin);
  const stored = { document, designRevision: 1 };
  expect(parseNodeSettingsSave({ settings: stored, expectedRevision: null })).not.toBeNull();
  expect(parseUiSettings(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  expect(parseUiSettings({ document })).toBeNull();
  expect(parseUiSettings({ ...stored, unexpected: "" })).toBeNull();
  expect(resolveUi(document, directoryDesign).issues).toEqual([]);
  const [layout] = directoryDesign.layouts;
  const candidate = {
    ...directoryDesign,
    layouts: [{ ...layout, ports: [...layout.ports.filter(({ id }) => id !== "search-action"),
      { id: "submit-query", name: "Submit query", slotId: "query", kind: "action" as const, port: "enter", required: true },
    ] }],
  };
  expect(parseDesignSystemDocument(candidate)).not.toBeNull();
  expect(resolveUi(document, candidate).issues).toEqual(["Binding for search · click needs review.", "Submit query needs a module binding."]);
  expect(stored.designRevision).toBe(1);
  expect(resolveUi(document, directoryDesign).activeBindings).toHaveLength(5);
});

test("HTTP picks up removed, revised, or incompatible operations without changing the saved pin", () => {
  const detail = {
    artifact: { id: "sample-directory", label: "Directory", sample: true, repository: "fixture", revision: "rev", path: "openapi.json", sha256: pin.sha256 },
    openapi: "3.0.3", title: "Directory", version: "1", schemas: {}, securitySchemes: {},
    operations: [{
      operationId: pin.operationId, method: "GET", path: "/directory", summary: "Directory", parameters: [],
      responses: [], security: [], inputFingerprint: pin.inputFingerprint, outputFingerprint: pin.outputFingerprint,
    }],
  } satisfies ApiArtifactDetail;
  expect(contractIssue(pin, detail)).toBeUndefined();
  expect(httpFixture(pin, detail)).toBe("directory");
  expect(httpFixture(pin, { ...detail, artifact: { ...detail.artifact, sample: false } })).toBeUndefined();
  expect(httpFixture(pin, { ...detail, operations: [{ ...detail.operations[0], method: "POST" }] })).toBeUndefined();
  expect(contractIssue(pin, { ...detail, operations: [] })).toMatch(/removed/);
  expect(httpFixture(pin, { ...detail, operations: [] })).toBeUndefined();
  expect(contractIssue(pin, { ...detail, operations: [{ ...detail.operations[0], inputFingerprint: pin.outputFingerprint }] }))
    .toMatch(/input schema changed/);
  expect(contractIssue(pin, { ...detail, artifact: { ...detail.artifact, sha256: "d".repeat(64) } })).toMatch(/schema still matches/);
  expect(httpFixture(pin, { ...detail, artifact: { ...detail.artifact, sha256: "d".repeat(64) } })).toBeUndefined();
  const reversed = Object.fromEntries(Object.entries(pin).reverse()) as OperationPin;
  expect(sameOperationPin(pin, reversed)).toBe(true);
  expect(sameOperationPin(pin, { ...pin, outputFingerprint: pin.inputFingerprint })).toBe(false);
  expect(pin.sha256).toBe("a".repeat(64));
});

test("preview treats user text as inert JSON and applies a no-network policy", () => {
  const document = customerDirectoryUi(pin);
  const { groups, activeBindings } = resolveUi(document, directoryDesign);
  const payload = "</script><script src='https://example.com/track'>";
  const preview = previewSource({
    name: payload, groups, tokens: directoryDesign.tokens, bindings: activeBindings, modules: document.modules, state: "success",
  });
  expect(preview).toContain("connect-src 'none'");
  expect(preview).not.toContain(payload);
  expect(preview).toContain("\\u003c/script\\u003e");
  expect(preview).not.toMatch(/\b(fetch|XMLHttpRequest|localStorage.getItem|indexedDB.open)\s*\(/);
});
