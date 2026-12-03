import type postgres from "postgres";
import { activeDeployment } from "../graph-model.ts";
import { fileBucketDraftType } from "../draft-catalog.ts";
import { isId } from "../draft-data.ts";
import type { EnvironmentGraph } from "../graph-data.ts";
import { boundNodeKey, draftNodeKey, parseNodeNameSave, parseNodeSettingsSave, parseStackTemplateSave } from "../node-editor-data.ts";
import type { NodeEditorIdentity, NodeSettings } from "../node-editor-data.ts";
import { editorKind, kindsWithTemplates } from "../node-editors/contract.ts";
import type { EditorKind, EditorMode } from "../node-editors/contract.ts";
import type { EditorSave, NodeEditorResult } from "../node-editors/editor-data.ts";
import { validateDataServices } from "../node-editors/data-services/settings.ts";
import { validateObservability } from "../node-editors/observability/settings.ts";
import { validateRuntime } from "../node-editors/runtime/settings.ts";
import { inspectTemplate, validateTemplate } from "../node-editors/runtime/template-data.ts";
import { loadGraphDraft, lockGraphDraft } from "./graph-drafts.ts";
import { loadHandlerTrace } from "./handler-source.ts";
import {
  loadNodeEditor, loadNodeNames, loadResourceNodeKeys, loadStackTemplate, nodeEditorStorageAvailable,
  saveNodeName, saveNodeSettings, saveStackTemplate,
} from "./node-editor-store.ts";
import type { NodeEditorScope } from "./node-editor-store.ts";
import { readGraph } from "./read-graph.ts";

export class NodeEditorRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type EditorNode = NodeEditorIdentity & { name: string };
type EditorGraph = { graph: EnvironmentGraph; live: Map<string, EditorNode>; draft: Map<string, EditorNode>; edges: { source: string; target: string }[] };

async function describeEditorGraph(reader: postgres.Sql, writer: postgres.ISql, scope: NodeEditorScope, selection: {
  tenant: string; app: string; environment: string;
}): Promise<EditorGraph> {
  const [{ graph }, mappings, draft, deleted] = await Promise.all([
    readGraph(reader, selection), loadResourceNodeKeys(reader, scope), loadGraphDraft(writer, scope),
    reader<{ id: string; kind: string }[]>`
      SELECT id, kind FROM app_platform.resource_bindings
      WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND status = 'deleted'
    `,
  ]);
  if (!graph || graph.environment.id !== scope.environment_id) throw new NodeEditorRequestError(404, "Environment unavailable.");

  const live = new Map(graph.resources.map(({ id, name, kind }) => [id, {
    nodeId: id, name, blockType: kind === "object_bucket" ? fileBucketDraftType : kind,
    logicalKey: mappings.get(id) ?? boundNodeKey(kind, id),
  }]));
  const nodes = draft ? new Map<string, EditorNode>() : new Map(live);
  if (draft) {
    const deletedById = new Map(deleted.map(({ id, kind }) => [id, kind]));
    for (const { id, type, label } of draft.document.nodes) {
      const deletedKind = deletedById.get(id);
      const current = live.get(id) ?? (deletedKind && {
        blockType: deletedKind === "object_bucket" ? fileBucketDraftType : deletedKind,
        logicalKey: mappings.get(id) ?? boundNodeKey(deletedKind, id),
      });
      if (current && current.blockType !== type) continue;
      if (!editorKind(type)) continue;
      nodes.set(id, { nodeId: id, blockType: type, name: label, logicalKey: (current && current.logicalKey) || draftNodeKey(id) });
    }
  }
  return { graph, live, draft: nodes, edges: draft?.document.edges ?? [] };
}

function queryNode(data: EditorGraph, id: string, mode: EditorMode) {
  const node = data[mode].get(id);
  if (!node || !editorKind(node.blockType)) {
    throw new NodeEditorRequestError(404, mode === "draft" ? "Save this node in the Infrastructure draft before editing its settings." : "This node is no longer in the environment.");
  }
  return node;
}

function resolveStack(data: EditorGraph, node: EditorNode, stackId: unknown, mode: EditorMode) {
  if (node.blockType === "stack") return node;
  if (!isId(stackId)) return null;
  const stack = data[mode].get(stackId);
  return stack?.blockType === "stack" ? stack : null;
}

function validateEditorSettings(kind: EditorKind, settings: NodeSettings, modeData: EditorGraph, node: EditorNode, mode: EditorMode) {
  const { stackNodeId, templateLogicalId, ...own } = settings;
  if (stackNodeId !== undefined && (!kindsWithTemplates.includes(kind) || !resolveStack(modeData, node, stackNodeId, mode))) {
    return "Choose a saved stack in this environment.";
  }
  if (templateLogicalId !== undefined && (!stackNodeId || typeof templateLogicalId !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,254}$/.test(templateLogicalId))) {
    return "Choose a resource from the owning stack.";
  }
  const references = kind === "Compute" ? Object.values(own.sourceBindings ?? {})
    : kind === "Hosting" && own.backendNodeId ? [own.backendNodeId] : [];
  const linked = linkedNodes(modeData, node.nodeId);
  if (references.some((id) => typeof id !== "string" || !linked.has(id) || !modeData[mode].has(id))) {
    return "Choose a node connected in the saved Infrastructure draft.";
  }
  if (kind === "Database" || kind === "CloudFormation stack") return "This node has no additional design settings.";
  return validateRuntime(kind, own) ?? validateDataServices(kind, own) ?? validateObservability(kind, own);
}

function parseSave(value: unknown): EditorSave {
  const invalid = () => new NodeEditorRequestError(422, "Check the edited name, settings, and template.");
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const fields = value as Record<string, unknown>;
  if (Object.keys(fields).some((key) => !["name", "settings", "template", "stackId"].includes(key))) throw invalid();
  const name = fields.name === undefined ? undefined : parseNodeNameSave(fields.name);
  const settings = fields.settings === undefined ? undefined : parseNodeSettingsSave(fields.settings);
  const template = fields.template === undefined ? undefined : parseStackTemplateSave(fields.template);
  const stackId = fields.stackId;
  if (name === null || settings === null || template === null || (!name && !settings && !template)
      || (stackId !== undefined && (!template || !isId(stackId)))) throw invalid();
  return { name, settings, template, stackId: typeof stackId === "string" ? stackId : undefined };
}

async function describeNode(
  sql: postgres.ISql, scope: NodeEditorScope, data: EditorGraph, node: EditorNode, mode: EditorMode,
  workspaceRoot: string, overrideStack?: string,
): Promise<NodeEditorResult> {
  const record = await loadNodeEditor(sql, scope, node);
  const settings = record.settings?.settings;
  const kind = editorKind(node.blockType);
  const chosen = kind && kindsWithTemplates.includes(kind) ? overrideStack ?? settings?.stackNodeId : undefined;
  const stack = resolveStack(data, node, chosen, mode);
  if (overrideStack && stack?.nodeId !== overrideStack) throw new NodeEditorRequestError(404, "That stack is unavailable.");
  const stacks = [...data[mode].values()].filter((item) => item.blockType === "stack")
    .map(({ nodeId, name }) => ({ id: nodeId, name }));

  const template = stack ? await loadStackTemplate(sql, scope, stack.logicalKey) : null;
  const trace = kind === "Compute" ? await loadHandlerTrace({
    workspaceRoot, repoPath: data.graph.app.repoPath, appId: scope.app_id, mode,
    deployedRevision: activeDeployment(data.graph)?.commit,
    handlerPath: typeof settings?.handlerPath === "string" ? settings.handlerPath : undefined,
    handlerExport: typeof settings?.handlerExport === "string" ? settings.handlerExport : undefined,
    bindings: getTraceBindings(data, node.nodeId, mode, settings),
  }) : undefined;

  return { ...record, template, stackId: stack?.nodeId ?? null, stacks, trace };
}

function linkedNodes(data: EditorGraph, nodeId: string) {
  return new Set(data.edges.flatMap(({ source, target }) => source === nodeId ? [target] : target === nodeId ? [source] : []));
}

function getTraceBindings(data: EditorGraph, nodeId: string, mode: EditorMode, settings?: NodeSettings): Record<string, string> {
  const expected = settings?.sourceBindings;
  if (!expected || typeof expected !== "object" || Array.isArray(expected)) return {};
  const linked = linkedNodes(data, nodeId);
  return Object.fromEntries(Object.entries(expected).flatMap(([name, id]) => {
    const resource = typeof id === "string" && linked.has(id) ? data[mode].get(id) : undefined;
    return resource ? [[name, resource.name]] : [];
  }));
}

export async function handleNodeEditor({
  reader, writer, scope, selection, nodeId, stackId, mode, workspaceRoot, body,
}: {
  reader: postgres.Sql;
  writer: postgres.Sql;
  scope: NodeEditorScope;
  selection: { tenant: string; app: string; environment: string };
  nodeId?: string;
  stackId?: string;
  mode?: EditorMode;
  workspaceRoot: string;
  body?: unknown;
}): Promise<NodeEditorResult | Record<string, string>> {
  if (!await nodeEditorStorageAvailable(reader)) {
    if (!nodeId) return {};
    throw new NodeEditorRequestError(503, "Node editor storage is unavailable. Apply the node editor migration.");
  }
  if (!nodeId || !mode) {
    const data = await describeEditorGraph(reader, writer, scope, selection);
    const names = await loadNodeNames(reader, scope);
    return Object.fromEntries([...new Map([...data.live, ...data.draft]).values()].flatMap(({ nodeId: id, logicalKey }) => {
      const name = names.get(logicalKey);
      return name === undefined ? [] : [[id, name]];
    }));
  }

  if (body === undefined) {
    const data = await describeEditorGraph(reader, writer, scope, selection);
    return describeNode(writer, scope, data, queryNode(data, nodeId, mode), mode, workspaceRoot, stackId);
  }

  const save = parseSave(body);
  const { data, node } = await writer.begin(async (tx) => {
    await lockGraphDraft(tx, scope);
    const data = await describeEditorGraph(reader, tx, scope, selection);
    const node = queryNode(data, nodeId, mode);
    const kind = editorKind(node.blockType)!;
    if (save.settings) {
      const problem = validateEditorSettings(kind, save.settings.settings, data, node, mode);
      if (problem) throw new NodeEditorRequestError(422, problem);
    }
    if (save.template && kind !== "CloudFormation stack" && !kindsWithTemplates.includes(kind)) {
      throw new NodeEditorRequestError(422, "This editor does not own a template.");
    }
    if (save.name) await saveNodeName(tx, scope, node, save.name);
    if (save.settings) await saveNodeSettings(tx, scope, node, save.settings);
    if (save.template || save.settings?.settings.templateLogicalId) {
      const { settings } = await loadNodeEditor(tx, scope, node);
      const stack = resolveStack(data, node, settings?.settings.stackNodeId, mode);
      if (save.template) {
        if (!stack || stack.nodeId !== save.stackId) throw new NodeEditorRequestError(409, "The selected stack changed. Reopen the template.");
        const issue = validateTemplate(save.template.content);
        if (issue) throw new NodeEditorRequestError(422, issue);
        const retained = new Set(inspectTemplate(save.template.content).resources.map(({ id }) => id));
        const activeKeys = new Set([...data.live.values(), ...data.draft.values()].map(({ logicalKey }) => logicalKey));
        const references = await tx<{ node_key: string; resource: string }[]>`
          SELECT node_key, settings->>'templateLogicalId' AS resource
          FROM app_platform.infrastructure_node_settings
          WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id}
            AND settings->>'stackNodeId' = ${stack.nodeId} AND settings ? 'templateLogicalId'
        `;
        const missing = [...new Set(references.filter(({ node_key, resource }) => activeKeys.has(node_key) && !retained.has(resource))
          .map(({ resource }) => resource))];
        if (missing.length) {
          throw new NodeEditorRequestError(422, `Unlink ${missing.join(", ")} in their node editors before removing them.`);
        }
        await saveStackTemplate(tx, scope, stack.logicalKey, save.template);
      } else if (save.settings?.settings.templateLogicalId) {
        const template = stack && await loadStackTemplate(tx, scope, stack.logicalKey);
        if (!template || !inspectTemplate(template.content).resources.some(({ id }) => id === save.settings?.settings.templateLogicalId)) {
          throw new NodeEditorRequestError(422, "That resource is unavailable in the owning stack.");
        }
      }
    }
    return { data, node };
  });
  return describeNode(writer, scope, data, node, mode, workspaceRoot);
}
