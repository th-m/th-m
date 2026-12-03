import type { NodeEditorRecord, NodeNameSave, NodeSettingsSave, SavedStackTemplate, StackTemplateSave } from "../node-editor-data";
import type { EditorMode } from "./contract";
import type { HandlerTraceReport } from "./runtime/trace-data";

export type EditorScope = { tenant: string; project: string; environment?: string };

export type StackChoice = { id: string; name: string };

export type NodeEditorResult = NodeEditorRecord & {
  template: SavedStackTemplate | null;
  stackId: string | null;
  stacks: StackChoice[];
  trace?: HandlerTraceReport;
};

export type EditorSave = {
  name?: NodeNameSave;
  settings?: NodeSettingsSave;
  template?: StackTemplateSave;
  stackId?: string;
};

function editorUrl(scope: EditorScope, nodeId?: string, mode?: EditorMode, stackId?: string) {
  const { tenant, project, environment } = scope;
  const search = new URLSearchParams({ tenant, project });
  if (environment) search.set("environment", environment);
  if (nodeId) search.set("node", nodeId);
  if (mode) search.set("mode", mode);
  if (stackId) search.set("stack", stackId);
  return `/api/node-editor?${search}`;
}

export class NodeEditorError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new NodeEditorError(response.status, result.error ?? "The node editor is unavailable.");
  return result as T;
}

export async function readNodeEditor(scope: EditorScope, nodeId: string, mode: EditorMode, signal: AbortSignal, stackId?: string) {
  return readResponse<NodeEditorResult>(await fetch(editorUrl(scope, nodeId, mode, stackId), { signal }));
}

export async function readNodeNames(scope: EditorScope, signal: AbortSignal) {
  return readResponse<Record<string, string>>(await fetch(editorUrl(scope), { signal }));
}

export async function saveNodeEditor(scope: EditorScope, nodeId: string, mode: EditorMode, save: EditorSave) {
  return readResponse<NodeEditorResult>(await fetch(editorUrl(scope, nodeId, mode), {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(save),
  }));
}
