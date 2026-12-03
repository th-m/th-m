import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { apiDraftType, uiDraftType } from "../src/draft-catalog";
import type { SavedDraft } from "../src/draft-data";
import type { DesignSystemRevision } from "../src/design-system/document";
import type { ApiArtifactDetail, ApiArtifactSummary } from "../src/node-editors/apps/api-data";
import type { NodeEditorResult } from "../src/node-editors/editor-data";
import { createFixtureGraphHandler } from "../src/server/graph-api";

export async function verifyAppsApi(socket: string) {
  const handler = createFixtureGraphHandler({ APP_PLATFORM_DB_SOCKET: socket });
  const server = createServer((req, res) => handler.middleware(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const app = { tenant: "atlas-demo", app: "docs-web" };
  const environment = { ...app, environment: "preview" };
  const endpoint = (path: string, params: Record<string, string>) => `${origin}${path}?${new URLSearchParams(params)}`;
  const editor = (node: string, scope = environment) => endpoint("/api/node-editor", { ...scope, node, mode: "draft" });
  const design = endpoint("/api/design-system", app);
  const artifact = (id?: string) => endpoint("/api/api-artifacts", { ...environment, ...(id ? { artifact: id } : {}) });
  const write = (target: string, body: unknown, requestOrigin = origin) => fetch(target, {
    method: "PUT", headers: { "Content-Type": "application/json", Origin: requestOrigin }, body: JSON.stringify(body),
  });
  async function read<T>(target: string | Response): Promise<T> {
    const result = typeof target === "string" ? await fetch(target) : target;
    assert.equal(result.status, 200, result.ok ? "" : await result.text());
    return result.json();
  }

  try {
    const apiId = randomUUID();
    const uiA = randomUUID();
    const uiB = randomUUID();
    const graph = endpoint("/api/graph-draft", environment);
    const current = await read<SavedDraft | null>(graph);
    await read(await write(graph, {
      expectedRevision: current?.revision ?? null,
      document: {
        nodes: [
          ...(current?.document.nodes ?? []),
          { id: apiId, type: apiDraftType, label: "Directory API", x: 0, y: 0 },
          { id: uiA, type: uiDraftType, label: "Customer Directory", x: 160, y: 0 },
          { id: uiB, type: uiDraftType, label: "Support Directory", x: 160, y: 120 },
        ],
        edges: [...(current?.document.edges ?? []), { id: randomUUID(), source: apiId, target: uiA }],
      },
    }));

    const listing = await read<ApiArtifactSummary[]>(artifact());
    const sample = listing.find(({ id }) => id === "sample-directory");
    assert.ok(sample, "The public sample must be selectable.");
    const detail = await read<ApiArtifactDetail>(artifact(sample.id));
    assert.equal(detail.artifact.sha256, sample.sha256);
    assert.ok(detail.operations.length);
    assert.ok(detail.operations.every(({ inputFingerprint, outputFingerprint }) => inputFingerprint && outputFingerprint));
    assert.equal((await fetch(`${artifact(sample.id)}&artifact=another`)).status, 400);
    assert.equal((await fetch(endpoint("/api/api-artifacts", { ...environment, tenant: "missing-tenant" }))).status, 404);
    assert.equal((await write(editor(apiId), { settings: { expectedRevision: null,
      settings: { artifactId: sample.id, artifactSha256: "0".repeat(64) } } })).status, 422);
    const apiSettings = { artifactId: sample.id, artifactSha256: sample.sha256 };
    await read(await write(editor(apiId), { settings: { expectedRevision: null, settings: apiSettings } }));
    assert.deepEqual((await read<NodeEditorResult>(editor(apiId))).settings?.settings, apiSettings);

    assert.deepEqual(await read(design), { current: null, revisions: [] });
    const empty = { version: 1, tokens: [], components: [], layouts: [] };
    const modeled = { ...empty, tokens: [{ id: "primary", name: "Primary", kind: "color", value: "#3153e6" }] };
    assert.equal((await write(design, { expectedRevision: null, document: modeled }, "http://127.0.0.1:1")).status, 403);
    assert.equal((await write(design, { expectedRevision: null, document: {} })).status, 422);
    const results = await Promise.all([
      write(design, { expectedRevision: null, document: modeled }),
      write(design, { expectedRevision: null, document: modeled }),
    ]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
    assert.deepEqual((await read<{ current: DesignSystemRevision }>(design)).current, { revision: 1, document: modeled });

    const pin = (designRevision: number, expectedRevision: number | null = null) => ({
      settings: { expectedRevision, settings: { designRevision } },
    });
    assert.equal((await write(editor(uiA), pin(2))).status, 422);
    await read(await write(editor(uiA), pin(1)));
    await read(await write(editor(uiB), pin(1)));
    await read(await write(design, { expectedRevision: 1, document: empty }));
    assert.deepEqual(await read(`${design}&revision=1`), { current: { revision: 1, document: modeled }, revisions: [2, 1] });
    assert.deepEqual(await read(`${design}&revision=2`), { current: { revision: 2, document: empty }, revisions: [2, 1] });
    assert.equal((await read<NodeEditorResult>(editor(uiA))).settings?.settings.designRevision, 1);
    await read(await write(editor(uiA), pin(2, 1)));
    assert.equal((await read<NodeEditorResult>(editor(uiA))).settings?.settings.designRevision, 2);
    assert.equal((await read<NodeEditorResult>(editor(uiB))).settings?.settings.designRevision, 1);
    const { operationId, inputFingerprint, outputFingerprint } = detail.operations[0];
    const operation = { artifactId: sample.id, sha256: sample.sha256, operationId, inputFingerprint, outputFingerprint };
    const moduleSettings = (digest: string) => ({ designRevision: 2, document: {
      version: 1, name: "Directory", placements: [], bindings: [],
      modules: [{ id: "lookup", name: "Find customer", kind: "http", operation: { ...operation, outputFingerprint: digest } }],
    } });
    assert.equal((await write(editor(uiA), { settings: { expectedRevision: 2, settings: moduleSettings("0".repeat(64)) } })).status, 422);
    await read(await write(editor(uiA), { settings: { expectedRevision: 2, settings: moduleSettings(outputFingerprint) } }));
    assert.deepEqual((await read<NodeEditorResult>(editor(uiA))).settings?.settings, moduleSettings(outputFingerprint));
    assert.equal((await fetch(editor(uiA, { ...environment, environment: "production" }))).status, 404);
    assert.equal((await fetch(`${design}&revision=3`)).status, 404);
    assert.equal((await fetch(`${design}&revision=1&revision=2`)).status, 400);
    assert.equal((await fetch(endpoint("/api/design-system", { ...app, app: "zzz-data-no-environment", revision: "1" }))).status, 404);
    assert.equal((await fetch(endpoint("/api/design-system", { tenant: "juniper-demo", app: "studio-web", revision: "1" }))).status, 404);
    console.log("Apps editor HTTP checks passed for artifact pins, app scope, and immutable Design System revision adoption.");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await handler.close();
  }
}
