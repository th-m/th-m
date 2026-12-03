import { atlasProjectId, juniperProjectId, projectWithoutEnvironmentId } from "./fixture-projects";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { databaseDraftType, fileBucketDraftType } from "../src/draft-catalog";
import type { DraftNode, SavedDraft } from "../src/draft-data";
import type { DataLinkState, ErdDocument, ErdField, ErdTable, SavedErd } from "../src/erd-data";
import { arrangeErdTables, erdCardWidth, placeNewTable } from "../src/erd-layout";
import { automaticTableIcon, prepareTablerIndex, searchTabler } from "../src/table-icon-search";

function verifyErdLayout() {
  const table = (id: string): ErdTable => ({
    id, name: id, x: 19, y: 8, fields: [{ id: id + "-id", name: "id", type: "uuid", key: "primary", nullable: false }],
  });
  const parent = table("parent"), child = table("child"), sibling = table("sibling");
  const other = table("other"), otherChild = table("other-child"), independent = table("independent");
  const link = (from: ErdTable, to: ErdTable) => ({
    id: `${from.id}-${to.id}`, sourceField: from.fields[0].id, targetField: to.fields[0].id,
  });
  const model: ErdDocument = {
    tables: [child, other, sibling, otherChild, parent, independent],
    foreignKeys: [link(child, parent), link(sibling, parent), link(otherChild, other)],
  };
  const heights = new Map(model.tables.map(({ id }) => [id, id === child.id ? 720 : 68]));
  const arranged = new Map(arrangeErdTables(model, heights).map((entry) => [entry.id, entry]));
  const point = (item: ErdTable) => arranged.get(item.id)!;
  assert.ok(point(child).x >= point(parent).x + erdCardWidth);
  assert.equal(point(child).y, point(parent).y);
  assert.equal(point(sibling).x, point(child).x);
  assert.ok(point(sibling).y >= point(child).y + 720);
  assert.ok(point(other).y > point(sibling).y);
  assert.equal(point(otherChild).y, point(other).y);
  assert.ok(point(independent).y > point(otherChild).y);
  assert.equal(point(parent).fields, parent.fields);

  const cycle = { ...model, tables: [child, parent], foreignKeys: [link(child, parent), link(parent, child)] };
  const cyclic = arrangeErdTables(cycle, heights);
  assert.ok(Math.abs(cyclic[0].x - cyclic[1].x) >= erdCardWidth);
  assert.deepEqual(arrangeErdTables(cycle, heights), cyclic);

  const first = placeNewTable([], heights);
  const second = placeNewTable([{ ...child, ...first }], heights);
  assert.equal(second.y, first.y);
  assert.ok(second.x >= first.x + erdCardWidth);
  const blocked = [child, parent, sibling].map((entry, index) => ({ ...entry, x: index * 320, y: 0 }));
  assert.ok(placeNewTable(blocked, new Map(blocked.map(({ id }) => [id, 720]))).y >= 720);
}

export async function verifyDataApi(origin: string) {
  verifyErdLayout();
  const index = prepareTablerIndex([["file-description", ["document"]], ["pdf", ["document"]], ["history", ["past", "revision"]]]);
  assert.deepEqual(searchTabler(index, "Revision"), ["history"]);
  assert.equal(automaticTableIcon(index, "Documents"), "file-description");
  assert.equal(automaticTableIcon(index, "DocumentVersion"), "file-description");
  assert.equal(automaticTableIcon(index, "NoSuchThing"), "table");
  const endpoint = (route: string, tenant: string, project: string, environment?: string) =>
    `${origin}/api/${route}?${new URLSearchParams({ tenant, project, ...(environment ? { environment } : {}) })}`;
  const atlas = (route: string, environment?: string) => endpoint(route, "atlas-demo", atlasProjectId, environment);
  const modelUrl = atlas("data-model");
  const preview = atlas("data-link", "preview");
  const production = atlas("data-link", "production");
  const put = (url: string, body: unknown, requestOrigin = origin) => fetch(url, {
    method: "PUT", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  async function get<T>(url: string): Promise<T> {
    const response = await fetch(url);
    assert.equal(response.status, 200, `${url} failed: ${response.status}`);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return response.json();
  }
  const targetKey: ErdField = { id: randomUUID(), name: "id", type: "uuid", key: "primary", nullable: false };
  const sourceField: ErdField = { id: randomUUID(), name: "document_id", type: "uuid", key: "none", nullable: false };
  const documentTable: ErdTable = { id: randomUUID(), name: "Document", x: 14, y: 20, fields: [targetKey] };
  const versionTable: ErdTable = { id: randomUUID(), name: "DocumentVersion", x: 300, y: -12, fields: [sourceField] };
  const graph: ErdDocument = {
    tables: [documentTable, versionTable],
    foreignKeys: [{ id: randomUUID(), sourceField: sourceField.id, targetField: targetKey.id }],
  };

  const juniper = endpoint("data-model", "juniper-demo", juniperProjectId);
  assert.equal(await get(modelUrl), null);
  assert.equal(await get(juniper), null);
  assert.equal(await get(endpoint("data-model", "atlas-demo", projectWithoutEnvironmentId)), null);
  assert.equal((await fetch(endpoint("data-model", "atlas-demo", juniperProjectId))).status, 404);
  assert.equal((await fetch(atlas("data-model", "preview"))).status, 400);
  assert.equal((await put(modelUrl, { expectedRevision: null, document: graph }, "http://localhost:1234")).status, 403);

  const changedTarget = (field: ErdField): ErdDocument => ({
    ...graph, tables: [{ ...documentTable, fields: [field] }, versionTable],
  });
  const invalid = [
    changedTarget({ ...targetKey, type: "integer" }),
    changedTarget({ ...targetKey, key: "none" }),
    changedTarget({ ...targetKey, id: randomUUID() }),
    changedTarget({ ...targetKey, nullable: true }),
    { ...graph, tables: [documentTable, { ...versionTable, name: " document " }] },
  ];
  for (const document of invalid) assert.equal((await put(modelUrl, { expectedRevision: null, document })).status, 400);

  const beforePromotion = await get(atlas("graph-promotions", "preview"));
  const race = await Promise.all([put(modelUrl, { expectedRevision: null, document: graph }),
    put(modelUrl, { expectedRevision: null, document: graph })]);
  assert.deepEqual(race.map(({ status }) => status).sort(), [200, 409]);
  assert.deepEqual(await get(modelUrl), { revision: 1, document: graph });
  const renamed = changedTarget({ ...targetKey, name: "document_id" });
  assert.equal((await put(modelUrl, { expectedRevision: 1, document: renamed })).status, 200);
  assert.equal((await put(modelUrl, { expectedRevision: 1, document: graph })).status, 409);
  const saved = await get<SavedErd>(modelUrl);
  assert.deepEqual(saved, { revision: 2, document: renamed });
  assert.equal(await get(juniper), null);
  const initialLink = { revision: null, choices: [], link: null };
  assert.deepEqual(await get(preview), initialLink);
  assert.deepEqual(await get(production), initialLink);

  const node = (label: string, type = databaseDraftType): DraftNode => ({ id: randomUUID(), type, label, x: 10, y: 20 });
  const previewDb = node("Preview DB");
  const prodDb = node("Production DB");
  const bucket = node("Bucket", fileBucketDraftType);
  const storeInfra = async (environment: string, transform: (nodes: DraftNode[]) => DraftNode[]) => {
    const url = atlas("graph-draft", environment);
    const current = await get<SavedDraft>(url);
    const result = await put(url, { expectedRevision: current.revision, document: {
      ...current.document, nodes: transform(current.document.nodes),
    } });
    assert.equal(result.status, 200);
    return get<SavedDraft>(url);
  };
  const saveLink = (url: string, nodeId: string | null, expectedRevision: number | null) =>
    put(url, { nodeId, expectedRevision });
  assert.equal((await saveLink(preview, previewDb.id, null)).status, 422);
  const infra = await storeInfra("preview", (nodes) => [...nodes, previewDb, bucket]);
  await storeInfra("production", (nodes) => [...nodes, prodDb]);
  assert.deepEqual((await get<DataLinkState>(preview)).choices, [{ id: previewDb.id, label: previewDb.label }]);
  assert.equal((await saveLink(preview, bucket.id, null)).status, 422);
  assert.equal((await saveLink(preview, prodDb.id, null)).status, 422);
  assert.equal((await saveLink(endpoint("data-link", "juniper-demo", atlasProjectId, "preview"),
    previewDb.id, null)).status, 404);
  assert.equal((await saveLink(preview, previewDb.id, null)).status, 200);
  assert.equal((await saveLink(production, prodDb.id, null)).status, 200);
  assert.deepEqual(await get(atlas("graph-draft", "preview")), infra);
  assert.deepEqual((await get<DataLinkState>(preview)).link, { id: previewDb.id, label: previewDb.label, missing: false });

  await storeInfra("preview", (nodes) => nodes.map((item) => item.id === previewDb.id ? { ...item, label: "Renamed DB" } : item));
  assert.equal((await get<DataLinkState>(preview)).link?.label, "Renamed DB");
  const replacement = node(previewDb.label);
  await storeInfra("preview", (nodes) => [...nodes.filter((item) => item.id !== previewDb.id), replacement]);
  assert.deepEqual((await get<DataLinkState>(preview)).link, { id: previewDb.id, label: previewDb.label, missing: true });
  assert.equal((await saveLink(preview, replacement.id, 1)).status, 200);
  assert.equal((await saveLink(preview, null, 1)).status, 409);
  assert.equal((await saveLink(preview, null, 2)).status, 200);
  const cleared = await get<DataLinkState>(preview);
  assert.equal(cleared.link, null);
  assert.equal(cleared.revision, 3);
  assert.equal((await saveLink(preview, replacement.id, null)).status, 409);
  assert.deepEqual((await get<DataLinkState>(production)).link, { id: prodDb.id, label: prodDb.label, missing: false });
  assert.deepEqual(await get(modelUrl), saved);
  assert.deepEqual(await get(atlas("graph-promotions", "preview")), beforePromotion);
  const withIcon = { ...saved.document, tables: saved.document.tables.map((entry, i) => i === 0
    ? { ...entry, iconId: "history" } : entry) };
  assert.equal((await put(modelUrl, { expectedRevision: 2, document: { ...withIcon,
    tables: [{ ...withIcon.tables[0], iconId: "not-a-tabler-icon" }, ...withIcon.tables.slice(1)],
  } })).status, 400);
  assert.equal((await put(modelUrl, { expectedRevision: 2, document: withIcon })).status, 200);
  assert.deepEqual(await get(modelUrl), { revision: 3, document: withIcon });
  assert.equal((await put(modelUrl, { expectedRevision: 3, document: saved.document })).status, 200);
  assert.deepEqual(await get(modelUrl), { revision: 4, document: saved.document });
  console.log("Data API verified model validation and scope, concurrent and stale saves, Database link identity and lifetime, and separate Infrastructure state.");
}
