import { atlasProjectId, juniperProjectId } from "./fixture-projects";
import assert from "node:assert/strict";
import postgres from "postgres";
import { readGraph } from "../src/server/read-graph.ts";

const preview = { tenant: "atlas-demo", project: atlasProjectId, environment: "preview" } as const;
const previewBucket = "10000000-0000-4000-8000-000000000061";

export async function verifyResourceObservations(socketDirectory: string, migrated = true) {
  assert.ok(socketDirectory.startsWith("/"), "The test requires a disposable PostgreSQL socket");
  const options = { database: "postgres", host: socketDirectory, max: 1, port: 5432, ssl: false as const };
  const reader = postgres({ ...options, username: "app_platform_fixture_reader" });
  const owner = postgres({ ...options, username: "postgres" });
  try {
    const { graph } = await readGraph(reader, preview);
    assert.ok(graph);
    const bucket = graph.resources.find(({ id }) => id === previewBucket);
    const index = graph.resources.find(({ kind }) => kind === "vector_index");
    assert.ok(bucket && index);
    if (!migrated) {
      assert.equal(bucket.observation, undefined);
      assert.equal(index.observation, undefined);
      return;
    }
    assert.deepEqual(bucket.observation, {
      kind: "object_bucket",
      objects: [{ key: "examples/getting-started.md", version: null }],
      truncated: false,
    });
    assert.deepEqual(index.observation, {
      kind: "vector_index", dimensions: 1_024, metric: "cosine", modelVersion: "fixture-embed-v1",
    });
    for (const request of [
      { ...preview, environment: "staging" },
      { ...preview, environment: "production" },
      { tenant: "juniper-demo", project: juniperProjectId, environment: "preview" },
      { tenant: "juniper-demo", project: juniperProjectId, environment: "production" },
    ]) {
      const result = await readGraph(reader, request);
      assert.ok(result.graph);
      assert.ok(result.graph.resources.every(({ observation }) => observation === undefined));
    }
    const added = await owner<{ id: string }[]>`
      INSERT INTO app_platform.object_artifacts (tenant_id, environment_id, bucket_binding_id, object_key, sha256)
      SELECT bucket.tenant_id, bucket.environment_id, bucket.id,
        'sample-bound-test/' || lpad(number::text, 3, '0'), repeat('c', 64)
      FROM app_platform.resource_bindings AS bucket
      CROSS JOIN generate_series(1, 101) AS number
      WHERE bucket.id = ${previewBucket}
      RETURNING id
    `;
    try {
      const result = await readGraph(reader, preview);
      const record = result.graph?.resources.find(({ id }) => id === previewBucket)?.observation;
      assert.ok(record?.kind === "object_bucket");
      assert.equal(record.objects.length, 100);
      assert.equal(record.objects[0]?.key, "examples/getting-started.md");
      assert.equal(record.truncated, true);
    } finally {
      if (added.length) await owner`DELETE FROM app_platform.object_artifacts WHERE id IN ${owner(added.map(({ id }) => id))}`;
    }
    console.log("Resource observations read back in Atlas Preview, respect the inventory limit, and stay scoped to their environment.");
  } finally {
    await Promise.all([reader.end({ timeout: 1 }), owner.end({ timeout: 1 })]);
  }
}
