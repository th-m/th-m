import { atlasProjectId } from "./fixture-projects";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { draftBlocks, fileBucketDraftType } from "../src/draft-catalog";
import type { DraftDocument, SavedDraft } from "../src/draft-data";
import { editorKind, editorKinds } from "../src/node-editors/contract";
import type { NodeSettings } from "../src/node-editor-data";
import type { EditorSave, NodeEditorResult } from "../src/node-editors/editor-data";
import { createFixtureGraphHandler } from "../src/server/graph-api";

const scope = { tenant: "atlas-demo", project: atlasProjectId, environment: "preview" };
const liveStack = "10000000-0000-4000-8000-000000000060";
const liveBucket = "10000000-0000-4000-8000-000000000061";

export async function verifyNodeEditorApi(socket: string): Promise<void> {
  const supported = new Set([...draftBlocks.map(({ id }) => editorKind(id)), editorKind("stack"), editorKind("vector_index")]);
  assert.deepEqual(supported, new Set(editorKinds));
  assert.equal(editorKind("object_bucket"), editorKind(fileBucketDraftType));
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
    const bucket = liveBucket;
    const keyStore = randomUUID();
    const secret = randomUUID();
    const type = (name: string) => draftBlocks.find((entry) => entry.name === name)!.id;
    const extraKinds = ["Auth", "S3 vector index", "Realtime", "AsyncJob", "CronJob", "Hosting", "Agent", "KnowledgeBase", "EmailClient"] as const;
    const extra = Object.fromEntries(extraKinds.map((kind) => [kind, randomUUID()])) as Record<typeof extraKinds[number], string>;
    const edges = [
      { source: computeA, target: bucket }, { source: secret, target: extra.Auth },
      { source: computeA, target: extra["S3 vector index"] }, { source: extra.Hosting, target: computeA },
      { source: extra.Agent, target: computeA }, { source: extra.Agent, target: extra.KnowledgeBase },
      { source: extra.KnowledgeBase, target: extra["S3 vector index"] },
    ];
    const document: DraftDocument = {
      nodes: [
        { id: liveStack, type: "stack", label: "web-stack", x: 0, y: 0 },
        { id: computeA, type: type("Compute"), label: "Serve documents", x: 10, y: 0 },
        { id: computeB, type: type("Compute"), label: "Serve versions", x: 20, y: 0 },
        { id: bucket, type: fileBucketDraftType, label: "Document artifacts", x: 30, y: 0 },
        { id: keyStore, type: type("KVStore"), label: "Directory", x: 40, y: 0 },
        { id: secret, type: type("Secret"), label: "Scoped signing key", x: 50, y: 0 },
        ...extraKinds.map((kind, index) => ({ id: extra[kind], type: kind === "S3 vector index" ? "vector_index" : type(kind),
          label: kind, x: index * 40, y: 120 })),
      ],
      edges: edges.map((edge) => ({ ...edge, id: randomUUID() })),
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
    const savedExamples: Array<{ id: string; label: string; settings: NodeSettings }> = [
      { id: bucket, label: "FileBucket", settings: { mode: "existing", bucketName: "recorded-artifacts" } },
      { id: extra.Auth, label: "Auth", settings: { store: "cognito", provider: "oidc", issuerUrl: "https://id.example.test",
        clientId: "atlas-client", secretRef: secret } },
      { id: extra["S3 vector index"], label: "S3 vector index", settings: { vectorBucket: "assets-index",
        dimensions: 1024, embeddingDimensions: 1024, metric: "cosine", embeddingProducer: computeA } },
      { id: extra.Realtime, label: "Realtime", settings: { namespace: "editor", channel: "document.edited" } },
      { id: extra.AsyncJob, label: "AsyncJob", settings: { handlerPath: "src/index.ts", deliveryAttempts: 4, batchSize: 8, trackStatus: true } },
      { id: extra.CronJob, label: "CronJob", settings: { schedule: "rate(5 minutes)", timeZone: "Australia/Lord_Howe", enabled: true } },
      { id: extra.Hosting, label: "Hosting", settings: { framework: "Vite", sourceDirectory: "src",
        routeDeclarations: "/api -> backend", backendNodeId: computeA } },
      { id: extra.Agent, label: "Agent", settings: { prompt: "Summarize the sample document.", tools: [computeA],
        approvals: [computeA], knowledge: [extra.KnowledgeBase] } },
      { id: extra.KnowledgeBase, label: "KnowledgeBase", settings: { sourceType: "workspace", source: "docs/reference",
        index: extra["S3 vector index"], chunking: "fixed" } },
      { id: extra.EmailClient, label: "EmailClient", settings: { sender: "docs@example.test", subject: "Design review", body: "" } },
    ];
    for (const sample of savedExamples) {
      const savedResponse = await put(editor(sample.id), { settings: { expectedRevision: null, settings: sample.settings } });
      assert.equal(savedResponse.status, 200, sample.label + " settings response: " + await savedResponse.text());
      assert.deepEqual((await read(editor(sample.id))).settings, { revision: 1, settings: sample.settings }, sample.label);
    }
    assert.deepEqual((await read(editor(liveBucket, "live"))).settings, (await read(editor(liveBucket))).settings);
    const invalidReferences: Array<[string, NodeSettings]> = [
      [extra.Auth, { secretRef: computeA }], [extra["S3 vector index"], { embeddingProducer: bucket }],
      [extra.Agent, { knowledge: [computeA] }], [extra.KnowledgeBase, { index: computeA }],
    ];
    for (const [id, patch] of invalidReferences) {
      const sample = savedExamples.find((item) => item.id === id)!;
      assert.equal((await put(editor(id), { settings: { expectedRevision: 1, settings: { ...sample.settings, ...patch } } })).status, 422);
      assert.deepEqual((await read(editor(id))).settings?.settings, sample.settings);
    }

    const renamedResource = { expectedRevision: 1, content: template.content.replace("ArtifactBucket", "RenamedBucket") };
    assert.equal((await put(live, { template: renamedResource, stackId: liveStack })).status, 422);
    assert.deepEqual((await read(live)).template, { revision: 1, content: template.content });

    const withoutStack = {
      nodes: document.nodes.filter(({ id }) => id !== liveStack),
      edges: document.edges.filter(({ source, target }) => !(source === computeA && target === extra["S3 vector index"])),
    };
    assert.equal((await fetch(url("/api/graph-draft"), { method: "PUT", headers, body: JSON.stringify({
      expectedRevision: (revision ?? 0) + 1, document: withoutStack,
    }) })).status, 200);
    assert.equal((await fetch(editor(liveStack))).status, 404);
    assert.equal((await fetch(live)).status, 200);
    assert.equal((await read(editor(computeA))).template, null);
    const vectorId = extra["S3 vector index"];
    const vector = savedExamples.find(({ id }) => id === vectorId)!.settings;
    assert.equal((await put(editor(vectorId), { settings: { expectedRevision: 1, settings: { ...vector, metric: "euclidean" } } })).status, 200);
    assert.equal((await read(editor(vectorId))).settings?.settings.embeddingProducer, computeA);
    assert.equal((await put(editor(computeA), { settings: {
      expectedRevision: 1, settings: { ...settings.settings, runtime: "container" },
    } })).status, 200);
    assert.equal((await read(editor(computeA))).settings?.settings.stackNodeId, liveStack);
    assert.equal((await put(editor(computeA), { settings: {
      expectedRevision: 2, settings: { ...settings.settings, templateLogicalId: "DifferentResource" },
    } })).status, 422);
    console.log("Node editor HTTP checks passed for scope, atomic saves, aliases, shared templates, and typed settings.");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await handler.close();
  }
}
