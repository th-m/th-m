import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { draftBlocks, fileBucketDraftType } from "../src/draft-catalog";
import type { DraftDocument, SavedDraft } from "../src/draft-data";
import type { EditorSave, NodeEditorResult } from "../src/node-editors/editor-data";
import { createFixtureGraphHandler } from "../src/server/graph-api";

const scope = { tenant: "atlas-demo", app: "docs-web", environment: "preview" };
const liveStack = "10000000-0000-4000-8000-000000000060";

export async function verifyNodeEditorApi(socket: string): Promise<void> {
  const handler = createFixtureGraphHandler({ APP_PLATFORM_DB_SOCKET: socket });
  const server = createServer((req, res) => handler.middleware(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  function url(path: string, options: Record<string, string> = {}) {
    return `${origin}${path}?${new URLSearchParams({ ...scope, ...options })}`;
  }
  const headers = { "Content-Type": "application/json", Origin: origin };
  const editor = (node: string, mode = "draft") => url("/api/node-editor", { node, mode });
  const put = (target: string, body: EditorSave, requestOrigin = origin) => fetch(target, {
    method: "PUT", headers: { ...headers, Origin: requestOrigin }, body: JSON.stringify(body),
  });
  async function read(target: string, options?: RequestInit): Promise<NodeEditorResult> {
    const response = await fetch(target, options);
    assert.equal(response.status, 200, response.ok ? "" : await response.text());
    return response.json();
  }

  try {
    const name = { expectedRevision: null, displayName: "Reviewed web stack" };
    const live = editor(liveStack, "live");
    assert.equal((await read(live)).name, null);
    assert.equal((await put(live, { name }, "http://127.0.0.1:8")).status, 403);
    assert.equal((await read(live, { method: "PUT", headers, body: JSON.stringify({ name }) })).name?.displayName, name.displayName);
    assert.equal((await put(live, { name })).status, 409);
    assert.deepEqual(await (await fetch(url("/api/node-editor"))).json(), { [liveStack]: name.displayName });
    assert.equal((await fetch(editor(liveStack))).status, 404);
    assert.equal((await fetch(url("/api/node-editor", { node: liveStack, mode: "live", environment: "production" }))).status, 404);
    assert.equal((await fetch(`${live}&mode=draft`)).status, 400);

    const revision = (await (await fetch(url("/api/graph-draft"))).json() as SavedDraft | null)?.revision ?? null;
    const computeA = randomUUID();
    const computeB = randomUUID();
    const bucket = randomUUID();
    const keyStore = randomUUID();
    const secret = randomUUID();
    const type = (name: string) => draftBlocks.find((entry) => entry.name === name)!.id;
    const document: DraftDocument = {
      nodes: [
        { id: liveStack, type: "stack", label: "web-stack", x: 0, y: 0 },
        { id: computeA, type: type("Compute"), label: "Serve documents", x: 10, y: 0 },
        { id: computeB, type: type("Compute"), label: "Serve versions", x: 20, y: 0 },
        { id: bucket, type: fileBucketDraftType, label: "Document artifacts", x: 30, y: 0 },
        { id: keyStore, type: type("KVStore"), label: "Directory", x: 40, y: 0 },
        { id: secret, type: type("Secret"), label: "Scoped signing key", x: 50, y: 0 },
      ],
      edges: [{ id: randomUUID(), source: computeA, target: bucket }],
    };
    assert.equal((await fetch(url("/api/graph-draft"), { method: "PUT", headers, body: JSON.stringify({
      expectedRevision: revision, document,
    }) })).status, 200);
    assert.equal((await read(editor(liveStack))).name?.displayName, name.displayName);
    assert.equal((await read(editor(computeA))).trace?.source, "sample");
    assert.equal((await fetch(editor(computeA, "live"))).status, 404);

    const template = { expectedRevision: null, content: "Resources:\n  ArtifactBucket:\n    Type: AWS::S3::Bucket\n" };
    const settings = { expectedRevision: null, settings: { stackNodeId: liveStack, templateLogicalId: "ArtifactBucket" } };
    const first = await put(editor(computeA), { settings, template, stackId: liveStack });
    assert.equal(first.status, 200, first.ok ? "" : await first.text());
    const shared = await put(editor(computeB), { settings });
    assert.equal(shared.status, 200, shared.ok ? "" : await shared.text());
    assert.deepEqual((await read(editor(computeA))).template, (await read(editor(computeB))).template);
    assert.deepEqual((await read(live)).template, { revision: 1, content: template.content });
    assert.equal((await put(editor(computeA), { name, settings: { expectedRevision: 1, settings: {
      ...settings.settings, sourceBindings: { unrelated: keyStore },
    } } })).status, 422);
    assert.equal((await read(editor(computeA))).name, null);
    assert.equal((await put(editor(computeA), { name, template, stackId: liveStack })).status, 409);
    assert.equal((await read(editor(computeA))).name, null, "A failed template save must not commit the name");

    const keys = { fields: [{ name: "tenantId", type: "string" }], partitionKey: "tenantId" };
    assert.equal((await put(editor(keyStore), { settings: { expectedRevision: null, settings: keys } })).status, 200);
    assert.deepEqual((await read(editor(keyStore))).settings?.settings, keys);
    assert.equal((await put(editor(secret), { settings: { expectedRevision: null, settings: { value: "do-not-store" } } })).status, 422);
    assert.equal((await read(editor(secret))).settings, null);
    const renamedResource = { expectedRevision: 1, content: template.content.replace("ArtifactBucket", "RenamedBucket") };
    assert.equal((await put(live, { template: renamedResource, stackId: liveStack })).status, 422);
    assert.deepEqual((await read(live)).template, { revision: 1, content: template.content });

    const withoutStack = { nodes: document.nodes.filter(({ id }) => id !== liveStack), edges: document.edges };
    assert.equal((await fetch(url("/api/graph-draft"), { method: "PUT", headers, body: JSON.stringify({
      expectedRevision: (revision ?? 0) + 1, document: withoutStack,
    }) })).status, 200);
    assert.equal((await fetch(editor(liveStack))).status, 404);
    assert.equal((await fetch(live)).status, 200);
    assert.equal((await read(editor(computeA))).template, null);
    assert.equal((await put(editor(computeA), { settings: { ...settings, expectedRevision: 1 } })).status, 422);
    console.log("Node editor HTTP checks passed for scope, atomic saves, aliases, shared templates, and typed settings.");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await handler.close();
  }
}
