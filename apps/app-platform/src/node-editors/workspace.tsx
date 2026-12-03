import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { PanelRight, Save } from "lucide-react";
import { HoverBorderGradient } from "../aceternity/hover-border-gradient";
import { isDraftLabel, maxDraftLabelLength } from "../draft-data";
import type { DraftActivity } from "../draft-editor";
import type { NodeSettings, SavedStackTemplate } from "../node-editor-data";
import { NodeReadDetails } from "../node-inspection";
import type { NodeTarget } from "../node-inspection";
import { editorKind, kindsWithTemplates } from "./contract";
import type { EditorKind, EditorMode, NodeEditorProps } from "./contract";
import { DataServicesEditor } from "./data-services";
import { isDataServiceKind } from "./data-services/settings";
import type { EditorSave, EditorScope, NodeEditorResult } from "./editor-data";
import { NodeEditorError, readNodeEditor, saveNodeEditor } from "./editor-data";
import { inspectTemplate } from "./runtime/template-data";
import { ObservabilityEditor } from "./observability";
import { isObservabilityKind } from "./observability/settings";

const RuntimeEditor = lazy(() => import("./runtime").then(({ RuntimeEditor }) => ({ default: RuntimeEditor })));
const ApiNodeEditor = lazy(() => import("./apps/api").then(({ ApiNodeEditor }) => ({ default: ApiNodeEditor })));
const UiNodeEditor = lazy(() => import("./apps/ui").then(({ UiNodeEditor }) => ({ default: UiNodeEditor })));
const appEditors: Partial<Record<EditorKind, typeof RuntimeEditor>> = { API: ApiNodeEditor, UI: UiNodeEditor };

const quietActivity: DraftActivity = { dirty: false, saving: false };
const emptySettings: NodeSettings = {};
type Load = {
  saved: NodeEditorResult;
  activeStackId: string | null;
  activeTemplate: SavedStackTemplate | null;
  template: string;
  settings: NodeSettings;
  displayName: string;
};

function prepare(result: NodeEditorResult, fallback: string): Load {
  return {
    saved: result,
    activeStackId: result.stackId,
    activeTemplate: result.template,
    template: result.template?.content ?? "",
    settings: result.settings?.settings ?? emptySettings,
    displayName: result.name?.displayName ?? fallback,
  };
}

function SpecializedEditor(props: NodeEditorProps) {
  if (isDataServiceKind(props.kind)) return <DataServicesEditor {...props} />;
  if (isObservabilityKind(props.kind)) return <ObservabilityEditor {...props} />;
  const Editor = appEditors[props.kind] ?? RuntimeEditor;
  return <Suspense fallback={<p className="node-editor-empty" role="status">Opening {props.kind} editor…</p>}>
    <Editor {...props} />
  </Suspense>;
}

export function NodeEditorWorkspace({ scope, mode, node, initiallyEditing, nameOnly, projectedName, onName, onActivity, onBeginEditing, select }: {
  scope: EditorScope; mode: EditorMode; node: NodeTarget; initiallyEditing: boolean; nameOnly?: boolean; projectedName?: string;
  onName: (id: string, name: string) => void;
  onActivity: (activity: DraftActivity) => void;
  onBeginEditing?: () => void;
  select?: (id: string) => void;
}) {
  const { tenant, project, environment } = scope;
  const { id, name } = node;
  const initialName = useRef(name);
  const [load, setLoad] = useState<Load>();
  const [editing, setEditing] = useState(initiallyEditing);
  const [problem, setProblem] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const lastProjectedName = useRef(projectedName);
  const [feedback, setFeedback] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loadingStack, setLoadingStack] = useState(false);
  const stackRequest = useRef<AbortController | undefined>(undefined);
  const workspace = useRef<HTMLElement>(null);
  const kind = editorKind(node.blockType);

  useEffect(() => {
    const controller = new AbortController();
    void readNodeEditor({ tenant, project, environment }, id, mode, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setLoad(prepare(result, initialName.current)); },
      (error: Error) => { if (!controller.signal.aborted) setProblem(error.message); },
    );
    return () => {
      controller.abort();
      stackRequest.current?.abort();
    };
  }, [tenant, project, environment, mode, id, attempt]);

  useEffect(() => {
    if (!nameOnly) workspace.current?.focus({ preventScroll: true });
  }, [nameOnly]);

  const dirtyName = !!load && load.displayName.trim() !== (load.saved.name?.displayName ?? initialName.current).trim();
  const dirtySettings = !!load && JSON.stringify(load.settings) !== JSON.stringify(load.saved.settings?.settings ?? emptySettings);
  const dirtyTemplate = !!load && load.template !== (load.activeTemplate?.content ?? "");
  const dirty = dirtyName || dirtySettings || dirtyTemplate;

  const loadedName = load?.saved.name?.displayName;
  useEffect(() => {
    if (projectedName === lastProjectedName.current) return;
    lastProjectedName.current = projectedName;
    if (load && !dirty && !saving && projectedName && projectedName !== loadedName) {
      setAttempt((n) => n + 1);
    }
  }, [projectedName, load, loadedName, dirty, saving]);

  useEffect(() => { onActivity({ dirty, saving: saving || loadingStack }); }, [onActivity, dirty, saving, loadingStack]);
  useEffect(() => () => onActivity(quietActivity), [onActivity]);

  function changeSettings(next: NodeSettings) {
    setLoad((current) => current && { ...current, settings: next });
    setFeedback(undefined);
  }

  function changeTemplate(next: string) {
    setLoad((current) => current && { ...current, template: next });
    setFeedback(undefined);
  }

  async function chooseStack(next: string) {
    if (!load || saving || loadingStack) return;
    if (dirtyTemplate && !window.confirm("Discard unsaved changes to this template?")) return;
    const nextSettings = { ...load.settings };
    delete nextSettings.templateLogicalId;
    if (!next) {
      delete nextSettings.stackNodeId;
      setLoad({ ...load, settings: nextSettings, template: "", activeTemplate: null, activeStackId: null });
      return;
    }
    stackRequest.current?.abort();
    const controller = new AbortController();
    stackRequest.current = controller;
    setLoadingStack(true);
    setProblem(undefined);
    setFeedback(undefined);
    try {
      const result = await readNodeEditor(scope, id, mode, controller.signal, next);
      if (controller.signal.aborted) return;
      nextSettings.stackNodeId = next;
      setLoad({ ...load, settings: nextSettings, template: result.template?.content ?? "",
        activeTemplate: result.template, activeStackId: result.stackId });
    } catch (error) {
      if (controller.signal.aborted) return;
      setProblem(error instanceof Error ? error.message : "Could not open the template.");
    } finally {
      if (!controller.signal.aborted) setLoadingStack(false);
    }
  }

  async function save() {
    if (!load || saving || loadingStack || !dirty || !isDraftLabel(load.displayName.trim())) return;
    const delta: EditorSave = {};
    if (dirtyName) delta.name = { expectedRevision: load.saved.name?.revision ?? null, displayName: load.displayName };
    if (dirtySettings) delta.settings = { expectedRevision: load.saved.settings?.revision ?? null, settings: load.settings };
    if (dirtyTemplate && load.activeStackId) {
      delta.template = { expectedRevision: load.activeTemplate?.revision ?? null, content: load.template };
      delta.stackId = load.activeStackId;
    }
    setSaving(true);
    setConflict(false);
    setProblem(undefined);
    setFeedback(undefined);
    try {
      const result = await saveNodeEditor(scope, id, mode, delta);
      setLoad(prepare(result, initialName.current));
      if (dirtyName && result.name) onName(id, result.name.displayName);
      setFeedback("Saved design.");
    } catch (error) {
      setConflict(error instanceof NodeEditorError && error.status === 409);
      setProblem(error instanceof Error ? error.message : "Could not save. Your edits are still here.");
    } finally {
      setSaving(false);
    }
  }

  const allowedEdit = !!kind && !!load;
  const currentNode = { ...node, name: projectedName ?? loadedName ?? name };
  const editingFields = (editing || !!nameOnly) && allowedEdit;
  const stackSelection = typeof load?.settings.stackNodeId === "string" ? load.settings.stackNodeId : "";
  const templateReady = editingFields ? !!load?.activeStackId : !!load?.saved.stackId;
  const templateRevision = editingFields ? load?.activeTemplate : load?.saved.template;
  const settings = editingFields ? load?.settings : load?.saved.settings?.settings;
  const templateResource = typeof settings?.templateLogicalId === "string" ? settings.templateLogicalId : "";
  const templateText = load?.template;
  const chooseResources = editingFields && !!kind && kindsWithTemplates.includes(kind) && !!stackSelection;
  const templateResources = useMemo(() => chooseResources && templateText ? inspectTemplate(templateText).resources : [], [chooseResources, templateText]);
  const status = saving ? "Saving…" : dirty ? "Unsaved edits" : load?.saved.settings ? `Settings revision ${load.saved.settings.revision}` : null;

  return <section className={nameOnly ? "database-name-editor" : "workspace node-inspection-view node-editor-workspace"}
    aria-label={nameOnly ? "Database display name" : "Infrastructure node editor"} tabIndex={nameOnly ? undefined : -1} ref={workspace}>
    {!nameOnly && <div className="workspace-bar node-editor-heading">
      <PanelRight size={18} aria-hidden="true" />
      <h2>{currentNode.name}</h2>
      {status && <span className="draft-status" role="status">{status}</span>}
      {allowedEdit && (editing ? <button type="button" className="draft-button" disabled={saving || loadingStack}
        onClick={() => setEditing(false)}>Read</button> : <HoverBorderGradient onClick={() => {
        setEditing(true);
        onBeginEditing?.();
      }}>Edit</HoverBorderGradient>)}
    </div>}
    {problem && <div className="node-editor-feedback" role="alert">{problem}
      {(!load || conflict) && <button className="draft-button" type="button" onClick={() => {
        if (dirty && !window.confirm("Discard unsaved node editor changes and reload?")) return;
        setProblem(undefined);
        setConflict(false);
        setLoad(undefined);
        setAttempt((n) => n + 1);
      }}>{conflict ? "Reload saved design" : "Try again"}</button>}
    </div>}
    {!load && !problem && <p role="status" className="node-editor-feedback">Loading node design…</p>}
    {feedback && <p className="node-editor-feedback" role="status">{feedback}</p>}
    {!nameOnly && <details className="node-editor-details">
      <summary>Details and connections</summary>
      <NodeReadDetails node={currentNode} select={select} />
    </details>}
    {editingFields && <div className="node-editor-workspace-fields">
      <label className="draft-field"><span>Display name</span>
        <input value={load.displayName} required maxLength={maxDraftLabelLength} disabled={saving || loadingStack}
          onChange={(event) => {
            const displayName = event.target.value;
            setLoad((current) => current && { ...current, displayName });
            setFeedback(undefined);
          }} />
      </label>
      {kind && kindsWithTemplates.includes(kind) && <label className="draft-field"><span>Owning stack</span>
        <select value={stackSelection} disabled={saving || loadingStack} onChange={(event) => void chooseStack(event.target.value)}>
          <option value="">No stack selected</option>
          {stackSelection && !load.saved.stacks.some(({ id }) => id === stackSelection) &&
            <option value={stackSelection}>Missing stack</option>}
          {load.saved.stacks.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>}
      {chooseResources && <label className="draft-field"><span>Stack resource</span>
        <select value={templateResource} disabled={saving || loadingStack} onChange={(event) => {
          const next = { ...load.settings };
          if (event.target.value) next.templateLogicalId = event.target.value;
          else delete next.templateLogicalId;
          changeSettings(next);
        }}>
          <option value="">No resource selected</option>
          {templateResource && !templateResources.some(({ id }) => id === templateResource) &&
            <option value={templateResource}>Missing resource</option>}
          {templateResources.map(({ id }) => <option value={id} key={id}>{id}</option>)}
        </select>
      </label>}
      <button className="draft-button draft-primary" type="button" onClick={() => void save()}
        disabled={!dirty || saving || loadingStack || !isDraftLabel(load.displayName.trim())}>
        <Save size={15} aria-hidden="true" />{nameOnly ? "Save name" : "Save design"}
      </button>
    </div>}
    {!nameOnly && kind && kind !== "Database" && load && <>
      {templateReady && <p className="node-editor-source">{templateRevision
        ? `Saved stack template · revision ${templateRevision.revision}` : "No saved stack template."}</p>}
      <fieldset className="node-editor-content" disabled={saving || loadingStack}>
        <legend className="visually-hidden">{kind} workspace</legend>
        <SpecializedEditor kind={kind} persisted={!dirty && !!load.saved.settings} edit={editingFields} node={currentNode}
          settings={settings ?? emptySettings} changeSettings={changeSettings} scope={scope} mode={mode}
          template={templateReady ? editingFields ? load.template : templateRevision?.content ?? "" : undefined}
          changeTemplate={editingFields && templateReady ? changeTemplate : undefined} templateResource={templateResource || undefined}
          templateKey={(editingFields ? load.activeStackId : load.saved.stackId) ?? undefined}
          trace={load.saved.trace} />
      </fieldset>
    </>}
  </section>;
}
