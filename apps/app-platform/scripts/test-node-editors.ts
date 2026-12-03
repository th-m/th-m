import assert from "node:assert/strict";
import postgres from "postgres";
import { boundNodeKey, draftNodeKey, parseNodeNameSave, parseNodeSettingsSave, parseStackTemplateSave } from "../src/node-editor-data.ts";
import type { NodeEditorIdentity } from "../src/node-editor-data.ts";
import {
  loadNodeEditor, loadNodeNames, loadResourceNodeKeys, loadStackTemplate, NodeEditorConflict,
  nodeEditorStorageAvailable, saveNodeName, saveNodeSettings, saveStackTemplate,
} from "../src/server/node-editor-store.ts";
import type { NodeEditorScope } from "../src/server/node-editor-store.ts";

const preview: NodeEditorScope = {
  tenant_id: "10000000-0000-4000-8000-000000000001",
  project_id: "10000000-0000-4000-8000-000000000005",
  environment_id: "10000000-0000-4000-8000-000000000010",
};
const production: NodeEditorScope = { ...preview, environment_id: "10000000-0000-4000-8000-000000000011" };
const staging: NodeEditorScope = { ...preview, environment_id: "10000000-0000-4000-8000-000000000012" };
const existingPreviewStack = "10000000-0000-4000-8000-000000000060";
const testProductionStack = "91000000-0000-4000-8000-000000000001";
const unrelatedStagingStack = "91000000-0000-4000-8000-000000000002";
const mappedStack = "91000000-0000-4000-8000-000000000003";
const computeNode = "91000000-0000-4000-8000-000000000004";

function identity(nodeId: string, logicalKey: string): NodeEditorIdentity {
  return { nodeId, logicalKey, blockType: "stack" };
}

export async function verifyNodeEditorStorage(socket: string): Promise<void> {
  assert.deepEqual(parseNodeNameSave({ expectedRevision: null, displayName: " Custom node " }), {
    expectedRevision: null, displayName: "Custom node",
  });
  assert.equal(parseNodeNameSave({ expectedRevision: 0, displayName: "Valid name" }), null);
  assert.equal(parseNodeNameSave({ expectedRevision: null, displayName: "Invalid \uD800 name" }), null);
  assert.deepEqual(parseNodeNameSave({ expectedRevision: null, displayName: "🌱 Workspace" }), {
    expectedRevision: null, displayName: "🌱 Workspace",
  });
  assert.equal(parseNodeSettingsSave({ expectedRevision: null, settings: { nested: { secretValue: "value" } } }), null);
  assert.ok(parseNodeSettingsSave({ expectedRevision: null, settings: { providerRef: "example", labels: ["🌱"] } }));
  assert.equal(parseStackTemplateSave({ expectedRevision: null, content: "   " }), null);

  const owner = postgres({ host: socket, username: "postgres", database: "postgres", ssl: false, max: 1 });
  const rollback = new Error("Roll back the editor verification fixture");
  try {
    await assert.rejects(owner.begin(async (sql) => {
      assert.equal(await nodeEditorStorageAvailable(sql), true);
      await sql`
        INSERT INTO app_platform.resource_bindings (id, tenant_id, environment_id, logical_key, kind, status)
        VALUES (${testProductionStack}, ${preview.tenant_id}, ${production.environment_id}, 'web-stack', 'stack', 'planned'),
               (${unrelatedStagingStack}, ${preview.tenant_id}, ${staging.environment_id}, 'web-stack', 'stack', 'planned')
      `;
      await sql`
        INSERT INTO app_platform.infrastructure_resource_identities (tenant_id, environment_id, binding_id, binding_kind, logical_node_id)
        VALUES (${preview.tenant_id}, ${preview.environment_id}, ${existingPreviewStack}, 'stack', ${mappedStack}),
               (${preview.tenant_id}, ${production.environment_id}, ${testProductionStack}, 'stack', ${mappedStack})
      `;
      const before = await sql`SELECT * FROM app_platform.resource_bindings ORDER BY id`;

      await sql`SET LOCAL ROLE app_platform_fixture_reader`;
      const previewKeys = await loadResourceNodeKeys(sql, preview);
      const productionKeys = await loadResourceNodeKeys(sql, production);
      const stagingKeys = await loadResourceNodeKeys(sql, staging);
      const stackKey = previewKeys.get(existingPreviewStack);
      assert.ok(stackKey);
      assert.equal(productionKeys.get(testProductionStack), stackKey);
      assert.equal(stagingKeys.has(unrelatedStagingStack), false);

      await sql`SET LOCAL ROLE app_platform_fixture_draft_writer`;
      const previewNode = identity(existingPreviewStack, stackKey);
      const productionNode = identity(testProductionStack, stackKey);
      assert.deepEqual(await loadNodeEditor(sql, preview, previewNode), { name: null, settings: null });
      await saveNodeName(sql, preview, previewNode, { expectedRevision: null, displayName: "Atlas web stack" });
      await assert.rejects(saveNodeName(sql, preview, previewNode,
        { expectedRevision: null, displayName: "Conflicting name" }), NodeEditorConflict);
      await saveNodeName(sql, production, productionNode, { expectedRevision: 1, displayName: "Atlas public web" });
      await assert.rejects(saveNodeName(sql, preview, previewNode,
        { expectedRevision: 1, displayName: "Stale name" }), NodeEditorConflict);
      assert.deepEqual(await loadNodeEditor(sql, preview, previewNode),
        { name: { displayName: "Atlas public web", revision: 2 }, settings: null });
      assert.deepEqual(await loadNodeEditor(sql, staging,
        identity(unrelatedStagingStack, boundNodeKey("stack", unrelatedStagingStack))), { name: null, settings: null });

      const runtime: NodeEditorIdentity = {
        nodeId: computeNode, logicalKey: draftNodeKey(computeNode), blockType: "@aws-cdk-blocks/bb-compute@1.0.0#Compute",
      };
      const settings = { stackId: previewNode.nodeId, handler: "src/handler.ts", options: { timeout: 30, labels: ["demo"] } };
      assert.deepEqual(await saveNodeSettings(sql, preview, runtime, { expectedRevision: null, settings }),
        { revision: 1, settings });
      assert.deepEqual(await loadNodeEditor(sql, preview, runtime), { name: null, settings: { revision: 1, settings } });
      assert.deepEqual(await loadNodeEditor(sql, production, runtime), { name: null, settings: null });
      await assert.rejects(saveNodeSettings(sql, preview, runtime, { expectedRevision: null, settings: {} }), NodeEditorConflict);

      const original = "Resources: {}";
      const revised = "Description: Second revision\nResources: {}";
      assert.deepEqual(await saveStackTemplate(sql, preview, stackKey, { expectedRevision: null, content: original }),
        { revision: 1, content: original });
      const runtimeStackKey = previewKeys.get(settings.stackId);
      assert.ok(runtimeStackKey);
      assert.deepEqual(await loadStackTemplate(sql, preview, runtimeStackKey), { revision: 1, content: original });
      assert.deepEqual(await saveStackTemplate(sql, preview, runtimeStackKey, { expectedRevision: 1, content: revised }),
        { revision: 2, content: revised });
      assert.deepEqual(await loadStackTemplate(sql, preview, stackKey), { revision: 2, content: revised });
      assert.deepEqual(await loadStackTemplate(sql, preview, stackKey, 1), { revision: 1, content: original });
      assert.equal(await loadStackTemplate(sql, production, stackKey), null);
      await assert.rejects(saveStackTemplate(sql, preview, runtimeStackKey, { expectedRevision: 1, content: original }),
        NodeEditorConflict);

      await sql`SET LOCAL ROLE app_platform_fixture_reader`;
      assert.equal((await loadNodeNames(sql, preview)).get(stackKey), "Atlas public web");
      assert.equal((await loadNodeNames(sql, production)).get(stackKey), "Atlas public web");
      await sql`RESET ROLE`;
      assert.deepEqual(await sql`SELECT * FROM app_platform.resource_bindings ORDER BY id`, before);
      throw rollback;
    }), (error) => error === rollback);
    console.log("Infrastructure names, scoped settings, stack revisions, and unchanged live bindings verified.");
  } finally {
    await owner.end({ timeout: 1 });
  }
}
