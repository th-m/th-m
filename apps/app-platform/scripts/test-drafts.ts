import { atlasProjectId, juniperProjectId } from "./fixture-projects";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { draftBlocks, fileBucketDraftType } from "../src/draft-catalog";
import { draftBodyLimit, withoutDraftContextNodes } from "../src/draft-data";
import type { DraftDocument, SavedDraft } from "../src/draft-data";
import type { PromotionHistory } from "../src/promotion-data";
import { connectGraphDatabase, createFixtureGraphHandler, draftWriterRole } from "../src/server/graph-api";
import { verifyDataApi } from "./test-data-models";
import { verifyOntologyApi } from "./test-ontology";

export async function verifyDraftApi(socket: string) {
  assert.equal(draftBlocks.filter(({ category }) => category !== "apps").length, 18);
  assert.deepEqual(draftBlocks.filter(({ category }) => category === "apps").map(({ name }) => name), ["API", "UI"]);
  assert.equal(new Set(draftBlocks.map(({ id }) => id)).size, draftBlocks.length);
  const handler = createFixtureGraphHandler({ APP_PLATFORM_DB_SOCKET: socket });
  const server = createServer((req, res) => {
    handler.middleware(req, res, () => { res.writeHead(404).end(); });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = (tenant: string, project: string, environment: string) =>
    `${origin}/api/graph-draft?${new URLSearchParams({ tenant, project, environment })}`;
  const preview = url("atlas-demo", atlasProjectId, "preview");
  const production = url("atlas-demo", atlasProjectId, "production");
  const juniper = url("juniper-demo", juniperProjectId, "preview");
  const put = (target: string, revision: number | null, document: unknown, requestOrigin = origin) => fetch(target, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Origin: requestOrigin },
    body: JSON.stringify({ expectedRevision: revision, document }),
  });
  const restore = async (target: string): Promise<SavedDraft | null> => {
    const response = await fetch(target);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return await response.json();
  };

  try {
    const source = randomUUID();
    const target = randomUUID();
    const document: DraftDocument = {
      nodes: [
        { id: source, type: "app", label: "Docs", x: 1, y: -2 },
        { id: target, type: fileBucketDraftType, label: "Build artifacts", x: 90, y: 130.5 },
      ],
      edges: [{ id: randomUUID(), source, target }],
    };
    const environment = { id: randomUUID(), type: "environment", label: "Preview", x: 15, y: 0 };
    const deployment = { id: randomUUID(), type: "deployment", label: "4c99acc", x: 30, y: 0 };
    const stack = { id: randomUUID(), type: "stack", label: "Stack", x: 90, y: -20 };
    const resourceLink = { id: randomUUID(), source: target, target: stack.id };
    assert.deepEqual(withoutDraftContextNodes({
      nodes: [...document.nodes, environment, deployment, stack],
      edges: [...document.edges, resourceLink, { id: randomUUID(), source: environment.id, target },
        { id: randomUUID(), source: target, target: deployment.id }],
    }), { nodes: [document.nodes[1], stack], edges: [resourceLink] });
    assert.equal(await restore(preview), null);
    assert.equal((await put(preview, null, document, "http://localhost:1234")).status, 403);
    assert.equal((await put(url("atlas-demo", juniperProjectId, "preview"), null, document)).status, 404);
    assert.equal((await fetch(`${origin}/api/graph-draft?tenant=atlas-demo`)).status, 400);

    const invalid = [
      { ...document, edges: [{ id: randomUUID(), source, target: source }] },
      { ...document, edges: [{ id: randomUUID(), source, target: randomUUID() }] },
      { ...document, nodes: [{ ...document.nodes[0], type: "unknown" }] },
      { ...document, nodes: [{ ...document.nodes[0], settings: { encryption: true } }] },
    ];
    for (const graph of invalid) assert.equal((await put(preview, null, graph)).status, 400);
    const oversize = await fetch(preview, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: " ".repeat(draftBodyLimit + 1),
    });
    assert.equal(oversize.status, 413);
    assert.equal(await restore(preview), null);

    const creates = await Promise.all([put(preview, null, document), put(preview, null, document)]);
    assert.deepEqual(creates.map(({ status }) => status).sort(), [200, 409]);
    assert.deepEqual(await restore(preview), { revision: 1, document });
    assert.equal(await restore(production), null);
    assert.equal(await restore(juniper), null);

    const alternatives = [101, 202].map((x) => ({
      ...document,
      nodes: [document.nodes[0], { ...document.nodes[1], x }],
    }));
    const updates = await Promise.all(alternatives.map((graph) => put(preview, 1, graph)));
    assert.deepEqual(updates.map(({ status }) => status).sort(), [200, 409]);
    const winner = alternatives[updates.findIndex(({ status }) => status === 200)];
    assert.deepEqual(await restore(preview), { revision: 2, document: winner });
    assert.equal((await put(preview, 2, invalid[0])).status, 400);
    assert.deepEqual(await restore(preview), { revision: 2, document: winner });

    assert.equal((await put(production, null, { nodes: [], edges: [] })).status, 200);
    assert.equal((await put(juniper, null, { nodes: [], edges: [] })).status, 200);
    assert.deepEqual(await restore(preview), { revision: 2, document: winner });
    assert.equal((await restore(production))?.revision, 1);
    assert.equal((await restore(juniper))?.revision, 1);
    console.log("Draft API verified scope, same-origin saves, validation, persistence, and concurrent revisions.");

    const promotions = (target: string) => target.replace("/api/graph-draft?", "/api/graph-promotions?");
    const historyAt = promotions(preview);
    const promote = (target: string, expectedRevision: number, body = { expectedRevision }, requestOrigin = origin) => fetch(target, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: requestOrigin },
      body: JSON.stringify(body),
    });
    const history = async (target = historyAt): Promise<PromotionHistory> => {
      const response = await fetch(target);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      return await response.json();
    };

    assert.deepEqual(await history(), { history: [], snapshot: null });
    assert.equal((await promote(historyAt, 2, undefined, "http://localhost:1234")).status, 403);
    const withoutOrigin = await fetch(historyAt, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: '{"expectedRevision":2}',
    });
    assert.equal(withoutOrigin.status, 403);
    const payload = { expectedRevision: 2, document: winner };
    assert.equal((await promote(historyAt, 2, payload)).status, 400);
    assert.equal((await promote(historyAt, 0)).status, 400);
    assert.equal((await fetch(`${historyAt}&revision=2&revision=3`)).status, 400);
    assert.equal((await fetch(`${historyAt}&revision=2e0`)).status, 400);
    assert.equal((await promote(promotions(url("atlas-demo", juniperProjectId, "preview")), 2)).status, 404);
    const juniperProduction = promotions(url("juniper-demo", juniperProjectId, "production"));
    assert.equal((await promote(juniperProduction, 1)).status, 409);

    // The SQL shape constraint can admit an invalid graph written directly with the draft role.
    const writer = connectGraphDatabase({ APP_PLATFORM_DB_SOCKET: socket }, draftWriterRole);
    try {
      await writer`
        INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
        VALUES ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000011',
                '{"nodes":[{}],"edges":[]}'::jsonb)
      `;
    } finally {
      await writer.end({ timeout: 1 });
    }
    assert.equal((await promote(juniperProduction, 1)).status, 422);
    assert.deepEqual(await history(juniperProduction), { history: [], snapshot: null });

    const first = await Promise.all([promote(historyAt, 2), promote(historyAt, 2)]);
    for (const result of first) {
      assert.equal(result.status, 200);
      assert.deepEqual(await result.json(), { promotedRevision: 2, intendedRevision: 2 });
    }
    const earlier = (await history()).snapshot;
    assert.equal(earlier?.revision, 2);
    assert.deepEqual(earlier?.document, winner);
    assert.deepEqual(await restore(preview), { revision: 2, document: winner });
    assert.deepEqual(await history(promotions(juniper)), { history: [], snapshot: null });
    assert.equal((await fetch(`${promotions(production)}&revision=2`)).status, 404);

    const renamed = (label: string): DraftDocument => ({
      ...winner,
      nodes: [winner.nodes[0], { ...winner.nodes[1], label }],
    });
    const third = renamed("Candidate draft");
    const fourth = renamed("Reviewed draft");
    const fifth = renamed("Newer saved draft");
    assert.equal((await put(preview, 2, third)).status, 200);
    assert.deepEqual((await history()).snapshot, earlier);
    assert.equal((await put(preview, 3, fourth)).status, 200);
    assert.equal((await promote(historyAt, 3)).status, 409);

    const [racingPromotion, racingSave] = await Promise.all([promote(historyAt, 4), put(preview, 4, fifth)]);
    assert.equal(racingSave.status, 200);
    assert.deepEqual(await restore(preview), { revision: 5, document: fifth });
    if (racingPromotion.status === 200) {
      assert.deepEqual((await history()).snapshot?.document, fourth);
    } else {
      assert.equal(racingPromotion.status, 409);
      assert.deepEqual((await history()).snapshot, earlier);
    }

    assert.equal((await promote(historyAt, 5)).status, 200);
    const retry = await promote(historyAt, 2);
    assert.equal(retry.status, 200);
    assert.deepEqual(await retry.json(), { promotedRevision: 2, intendedRevision: 5 });
    const latest = await history();
    assert.equal(latest.snapshot?.revision, 5);
    assert.deepEqual(latest.snapshot?.document, fifth);
    assert.deepEqual(latest.history.map(({ revision }) => revision), racingPromotion.ok ? [5, 4, 2] : [5, 2]);
    assert.deepEqual((await history(`${historyAt}&revision=2`)).snapshot, earlier);
    assert.equal((await fetch(`${historyAt}&revision=3`)).status, 404);
    console.log("Promotion API verified exact snapshots, scope, validation, stale requests, retries, history, and concurrent saves.");
    await verifyDataApi(origin);
    await verifyOntologyApi(origin);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await handler.close();
  }
}
