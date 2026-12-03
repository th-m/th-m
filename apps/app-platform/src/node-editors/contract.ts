import { draftTypeLabel } from "../draft-catalog.ts";
import type { NodeSettings } from "../node-editor-data.ts";
import type { NodeTarget } from "../node-inspection.tsx";
import type { EditorScope } from "./editor-data.ts";
import type { HandlerTraceReport } from "./runtime/trace-data.ts";

export const editorKinds = [
  "Auth", "KVStore", "Database", "FileBucket", "S3 vector index", "Realtime", "AsyncJob", "CronJob",
  "Compute", "Hosting", "Agent", "KnowledgeBase", "EmailClient", "AppSetting", "Secret",
  "Metrics", "Logger", "Tracer", "Dashboard", "CloudFormation stack",
  "API", "UI",
] as const;

export type EditorKind = typeof editorKinds[number];
export type EditorMode = "live" | "draft";

export const kindsWithTemplates: readonly EditorKind[] = ["Compute", "Realtime", "AsyncJob", "CronJob", "Hosting"];

export function editorKind(blockType: string): EditorKind | undefined {
  const label = blockType === "object_bucket" ? "FileBucket" : draftTypeLabel(blockType);
  return editorKinds.find((kind) => kind === label);
}

export type NodeEditorProps = {
  persisted?: boolean;
  kind: EditorKind;
  edit: boolean;
  settings: NodeSettings;
  changeSettings: (next: NodeSettings) => void;
  node: NodeTarget;
  scope?: EditorScope;
  mode?: EditorMode;
  template?: string;
  changeTemplate?: (body: string) => void;
  templateResource?: string;
  templateKey?: string;
  trace?: HandlerTraceReport;
};
