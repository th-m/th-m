import { publishedRevisionsPreserved } from "../node-editors/apps/composer/document.ts";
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
import { validateApiSettings } from "../node-editors/apps/api-data.ts";
import type { ApiArtifactDetail } from "../node-editors/apps/api-data.ts";
import { parseUiSettings, validateUiSettings } from "../node-editors/apps/ui-document.ts";
import type { OperationPin } from "../node-editors/apps/ui-document.ts";
import { settingList, validateDataServices } from "../node-editors/data-services/settings.ts";
import { readMetrics, readWidgets, validateObservability } from "../node-editors/observability/settings.ts";
import { validateRuntime } from "../node-editors/runtime/settings.ts";
import { inspectTemplate, validateTemplate } from "../node-editors/runtime/template-data.ts";
import { loadGraphDraft, lockGraphDraft } from "./graph-drafts.ts";
import { hasDesignSystemRevision } from "./design-system-store.ts";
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
type ReadApprovedArtifact = (id: string) => Promise<ApiArtifactDetail | undefined>;

async function describeEditorGraph(reader: postgres.Sql, writer: postgres.ISql, scope: NodeEditorScope, selection: {
  tenant: string; project: string; environment: string;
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

function validateEditorSettings(
  kind: EditorKind, settings: NodeSettings, modeData: EditorGraph, node: EditorNode, mode: EditorMode, previous: NodeSettings,
) {
  const { stackNodeId, templateLogicalId, ...own } = settings;
  if (stackNodeId !== undefined && (!kindsWithTemplates.includes(kind) || !isId(stackNodeId)
      || (stackNodeId !== previous.stackNodeId && !resolveStack(modeData, node, stackNodeId, mode)))) {
    return "Choose a saved stack in this environment.";
  }
  if (templateLogicalId !== undefined && (!stackNodeId || typeof templateLogicalId !== "string" || !/^[A-Za-z][A-Za-z0-9]{0,254}$/.test(templateLogicalId))) {
    return "Choose a resource from the owning stack.";
  }
  if (kind === "Database" || kind === "CloudFormation stack") return "This node has no additional design settings.";
  if (kind === "API") return validateApiSettings(own);
  if (kind === "UI") return validateUiSettings(own) ??
    (publishedRevisionsPreserved(parseUiSettings(previous)?.appGraph, parseUiSettings(own)?.appGraph)
      ? undefined : "Create a new Feature revision to edit a saved revision.");
  return validateRuntime(kind, own) ?? validateDataServices(kind, own) ?? validateObservability(kind, own);
}

function validateConnectedReferences(
  kind: EditorKind, settings: NodeSettings, graph: EditorGraph, node: EditorNode, mode: EditorMode, previous: NodeSettings,
) {
  const links = linkedNodes(graph, node.nodeId);
  function connected(id: unknown, required?: EditorKind): boolean {
    if (typeof id !== "string" || !links.has(id)) return false;
    const target = graph[mode].get(id);
    return !!target && (!required || editorKind(target.blockType) === required);
  }

  if (kind === "Compute") {
    const existing = new Map(Object.entries(previous.sourceBindings ?? {}));
    if (Object.entries(settings.sourceBindings ?? {}).some(([symbol, id]) => id !== existing.get(symbol) && !connected(id))) {
      return "Choose a data source connected in the saved Infrastructure draft.";
    }
  }
  if (kind === "Hosting" && settings.backendNodeId && settings.backendNodeId !== previous.backendNodeId && !connected(settings.backendNodeId)) {
    return "Choose a backend connected in the saved Infrastructure draft.";
  }
  const isGraphReference = (id: unknown) => typeof id === "string" && isId(id.toLowerCase());
  if (kind === "S3 vector index" && settings.embeddingProducer && settings.embeddingProducer !== previous.embeddingProducer
      && (!connected(settings.embeddingProducer)
      || !graph.edges.some(({ source, target }) => source === settings.embeddingProducer && target === node.nodeId))) {
    return "Choose an incoming embedding producer from the saved Infrastructure draft.";
  }
  if (kind === "Auth" && isGraphReference(settings.secretRef) && settings.secretRef !== previous.secretRef && !connected(settings.secretRef, "Secret")) {
    return "Choose a connected Secret or use a Secrets Manager ARN.";
  }
  if (kind === "KnowledgeBase" && isGraphReference(settings.index) && settings.index !== previous.index && !connected(settings.index, "S3 vector index")) {
    return "Choose a connected S3 vector index.";
  }
  if (kind === "Agent") {
    const priorTools = new Set(settingList(previous, "tools"));
    const priorKnowledge = new Set(settingList(previous, "knowledge"));
    if (settingList(settings, "tools").some((id) => isGraphReference(id) && !priorTools.has(id) && !connected(id))
        || settingList(settings, "knowledge").some((id) => isGraphReference(id) && !priorKnowledge.has(id) && !connected(id, "KnowledgeBase"))) {
      return "Choose connected tools and KnowledgeBase nodes.";
    }
  }
  if (kind === "Dashboard") {
    const priorWidgets = new Map(readWidgets(previous).map((item) => [item.id, item]));
    if (readWidgets(settings).some(({ id, computeId, metricNodeId, metric }) => {
      const prior = priorWidgets.get(id);
      return (computeId && computeId !== prior?.computeId && !connected(computeId, "Compute"))
        || (metricNodeId && (metricNodeId !== prior?.metricNodeId || metric !== prior?.metric) && !connected(metricNodeId, "Metrics"));
    })) {
      return "Choose connected Compute and Metrics nodes for Dashboard widgets.";
    }
  }
}

async function validateChangedMetrics(
  sql: postgres.ISql, scope: NodeEditorScope, settings: NodeSettings, previous: NodeSettings, graph: EditorGraph, mode: EditorMode,
) {
  const previousWidgets = new Map(readWidgets(previous).map((widget) => [widget.id, widget]));
  const changes = readWidgets(settings).flatMap(({ id, metricNodeId, metric }) => {
    const widget = previousWidgets.get(id);
    if (!metricNodeId || (metricNodeId === widget?.metricNodeId && metric === widget?.metric)) return [];
    const target = graph[mode].get(metricNodeId);
    return target ? [{ logicalKey: target.logicalKey, metric }] : [];
  });
  if (!changes.length) return;

  const keys = [...new Set(changes.map(({ logicalKey }) => logicalKey))];
  const rows = await sql<{ node_key: string; settings: NodeSettings }[]>`
    SELECT node_key, settings FROM app_platform.infrastructure_node_settings
    WHERE tenant_id = ${scope.tenant_id} AND environment_id = ${scope.environment_id} AND node_key IN ${sql(keys)}
  `;
  const definitions = new Map(rows.map(({ node_key, settings }) => [node_key, new Set(readMetrics(settings).map(({ name }) => name))]));
  if (changes.some(({ logicalKey, metric }) => !definitions.get(logicalKey)?.has(metric))) {
    return "Choose a metric from the connected node’s saved definitions.";
  }
}

function sameOperationPin(saved: OperationPin | undefined, next: OperationPin) {
  return saved?.artifactId === next.artifactId && saved.sha256 === next.sha256 && saved.operationId === next.operationId
    && saved.inputFingerprint === next.inputFingerprint && saved.outputFingerprint === next.outputFingerprint;
}

async function validateUiOperations(next: NodeSettings, previous: NodeSettings, readArtifact?: ReadApprovedArtifact) {
  const previousModules = new Map(parseUiSettings(previous)?.document?.modules.map((module) => [module.id, module]));
  const artifacts = new Map<string, ApiArtifactDetail | undefined>();
  for (const module of parseUiSettings(next)?.document?.modules ?? []) {
    if (module.kind !== "http" || !module.operation) continue;
    const pin = module.operation;
    const saved = previousModules.get(module.id);
    if (saved?.kind === "http" && sameOperationPin(saved.operation, pin)) continue;
    if (!artifacts.has(pin.artifactId)) artifacts.set(pin.artifactId, await readArtifact?.(pin.artifactId));
    const detail = artifacts.get(pin.artifactId);
    const operation = detail?.operations.find(({ operationId }) => operationId === pin.operationId);
    if (detail?.artifact.sha256 !== pin.sha256 || !operation || operation.inputFingerprint !== pin.inputFingerprint
        || operation.outputFingerprint !== pin.outputFingerprint) {
      throw new NodeEditorRequestError(422, "Choose an operation from the current approved API artifact.");
    }
  }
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
    workspaceRoot, repoPath: data.graph.project.repoPath, projectId: scope.project_id, mode,
    deployedRevision: activeDeployment(data.graph)?.commit,
    handlerPath: typeof settings?.handlerPath === "string" ? settings.handlerPath : undefined,
    handlerExport: typeof settings?.handlerExport === "string" ? settings.handlerExport : undefined,
    durable: settings?.runtime === "durable",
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
  reader, writer, scope, selection, nodeId, stackId, mode, workspaceRoot, body, readApprovedArtifact,
}: {
  reader: postgres.Sql;
  writer: postgres.Sql;
  scope: NodeEditorScope;
  selection: { tenant: string; project: string; environment: string };
  nodeId?: string;
  stackId?: string;
  mode?: EditorMode;
  workspaceRoot: string;
  body?: unknown;
  readApprovedArtifact?: ReadApprovedArtifact;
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
    const before = save.settings ? (await loadNodeEditor(tx, scope, node)).settings?.settings ?? {} : {};
    const next = save.settings?.settings;
    if (next) {
      const problem = validateEditorSettings(kind, next, data, node, mode, before)
        ?? validateConnectedReferences(kind, next, data, node, mode, before);
      if (problem) throw new NodeEditorRequestError(422, problem);
      if (kind === "API" && typeof next.artifactId === "string"
          && (next.artifactId !== before.artifactId || next.artifactSha256 !== before.artifactSha256)) {
        const digest = next.artifactSha256;
        const artifact = typeof digest === "string" ? await readApprovedArtifact?.(next.artifactId) : undefined;
        if (!artifact || artifact.artifact.sha256 !== digest) {
          throw new NodeEditorRequestError(422, "Choose an approved API artifact for this environment.");
        }
      }
      if (kind === "UI") {
        if (typeof next.designRevision === "number" && next.designRevision !== before.designRevision
            && !await hasDesignSystemRevision(tx, scope, next.designRevision)) {
          throw new NodeEditorRequestError(422, "Choose a saved Design System revision for this project.");
        }
        await validateUiOperations(next, before, readApprovedArtifact);
      }
      if (kind === "Dashboard") {
        const metricIssue = await validateChangedMetrics(tx, scope, next, before, data, mode);
        if (metricIssue) throw new NodeEditorRequestError(422, metricIssue);
      }
    }
    if (save.template && kind !== "CloudFormation stack" && !kindsWithTemplates.includes(kind)) {
      throw new NodeEditorRequestError(422, "This editor does not own a template.");
    }
    if (save.name) await saveNodeName(tx, scope, node, save.name);
    if (save.settings) await saveNodeSettings(tx, scope, node, save.settings);
    const changedResource = next?.templateLogicalId && (next.stackNodeId !== before.stackNodeId || next.templateLogicalId !== before.templateLogicalId);
    if (save.template || changedResource) {
      const current = next ?? (await loadNodeEditor(tx, scope, node)).settings?.settings;
      const stack = resolveStack(data, node, current?.stackNodeId, mode);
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
      } else {
        const template = stack && await loadStackTemplate(tx, scope, stack.logicalKey);
        if (!template || !inspectTemplate(template.content).resources.some(({ id }) => id === next?.templateLogicalId)) {
          throw new NodeEditorRequestError(422, "That resource is unavailable in the owning stack.");
        }
      }
    }
    return { data, node };
  });
  return describeNode(writer, scope, data, node, mode, workspaceRoot);
}
