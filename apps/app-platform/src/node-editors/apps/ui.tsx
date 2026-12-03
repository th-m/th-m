import { AppComposer } from "./composer/view";
import { emptyAppGraph } from "./composer/document";
import type { AppGraph } from "./composer/document";
import type { NodeSettings } from "../../node-editor-data";
import { useEffect, useRef, useState } from "react";
import { readDesignSystem } from "../../design-system/client";
import type { DesignSystemScope } from "../../design-system/client";
import { DesignPanel, IssueList, moveItem, OrderControls, SelectBox, TextBox } from "../../design-system/controls";
import { designRevision, emptyDesignSystem, records } from "../../design-system/document";
import type { DesignSystemDocument, DesignSystemRevision } from "../../design-system/document";
import { fixtureStates, ScreenPreview } from "../../design-system/preview";
import type { NodeEditorProps } from "../contract";
import { EditorTabs, RelationDiagram } from "../ui";
import type { ApiArtifactScope } from "./api-data";
import { readApiArtifact, sampleApiArtifactId } from "./api-data";
import { bindingKey, compatibleBinding, customerDirectoryUi, emptyUi, moduleMembers, parseUiSettings, resolveUi } from "./ui-document";
import type { Binding, Placement, PreviewState, UiDocument, UiSettings } from "./ui-document";
import { operationPin, UiModules, usePreviewHttpFixtures } from "./ui-modules";
import "../../design-system/style.css";

const tabs = ["Composition", "Modules", "Bindings"] as const;
const noChoice = { value: "", label: "None" };

function useUiDesign({ tenant, project }: DesignSystemScope | undefined = { tenant: "", project: "" }, revision: number | undefined) {
  const [selected, setSelected] = useState<DesignSystemRevision | null>(null);
  const [revisions, setRevisions] = useState<number[]>([]);
  const [candidate, setCandidate] = useState<DesignSystemRevision | null>(null);
  const [reload, setReload] = useState(0);
  const [issue, setIssue] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [candidateRequest, setCandidateRequest] = useState<AbortController>();
  useEffect(() => () => { candidateRequest?.abort(); }, [candidateRequest]);
  useEffect(() => {
    if (!tenant || !project) return;
    const controller = new AbortController();
    setLoading(true);
    setIssue(undefined);
    setSelected(null);
    setCandidate(null);
    (async () => {
      const latest = await readDesignSystem({ tenant, project }, undefined, controller.signal);
      if (controller.signal.aborted) return;
      setRevisions(latest.revisions);
      if (revision === undefined) return;
      if (revision === latest.current?.revision) setSelected(latest.current);
      else {
        const pinned = await readDesignSystem({ tenant, project }, revision, controller.signal);
        if (!controller.signal.aborted) setSelected(pinned.current);
      }
    })().catch((error: unknown) => {
      if (!controller.signal.aborted) setIssue(error instanceof Error ? error.message : "The Design System is unavailable.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [tenant, project, revision, reload]);

  async function inspect(next: number) {
    if (!tenant || !project) return;
    candidateRequest?.abort();
    const request = new AbortController();
    setCandidateRequest(request);
    setIssue(undefined);
    try {
      const { current } = await readDesignSystem({ tenant, project }, next, request.signal);
      if (!request.signal.aborted) setCandidate(current);
    } catch (error) {
      if (!request.signal.aborted) setIssue(error instanceof Error ? error.message : "The candidate revision is unavailable.");
    }
  }
  function cancel() {
    candidateRequest?.abort();
    setCandidate(null);
  }
  function adopted(next: DesignSystemRevision) {
    setCandidate(null);
    setSelected(next);
  }
  return { selected, revisions, candidate, inspect, cancel, adopted, issue, loading, refresh: () => {
    cancel();
    setReload((old) => old + 1);
  } };
}

function Composition({ document, design, edit, change, sample }: {
  document: UiDocument;
  design: DesignSystemDocument;
  edit: boolean;
  change: (next: UiDocument) => void;
  sample?: () => void;
}) {
  const [kind, setKind] = useState<Placement["type"]>("layout");
  const [selected, setSelected] = useState("");
  const library = kind === "layout" ? design.layouts : design.components;
  const choice = library.find(({ id }) => id === selected) ?? library[0];
  return <DesignPanel title="Screen composition">
    {edit && <TextBox label="Screen name" value={document.name} change={(name) => change({ ...document, name })} />}
    {!edit && <p>{document.name}</p>}
    {document.placements.length > 0 ? <ol className="design-composition">
      {document.placements.map((placement, index) => {
        const entry = (placement.type === "layout" ? design.layouts : design.components).find(({ id }) => id === placement.ref);
        const name = entry?.name ?? placement.ref;
        return <li key={placement.id}>
          <strong>{name} <small className="design-muted">{entry ? placement.type : "Missing from revision"}</small></strong>
          {edit && <OrderControls label={name} index={index} count={document.placements.length}
            move={(amount) => change({ ...document, placements: moveItem(document.placements, index, amount) })}
            remove={() => change({
              ...document,
              placements: document.placements.filter(({ id }) => id !== placement.id),
              bindings: document.bindings.filter((binding) => binding.placement !== placement.id),
            })} />}
        </li>;
      })}
    </ol> : <p className="design-muted">The screen has no components or layouts yet.</p>}
    {edit && <div className="design-row">
      <SelectBox label="Library type" value={kind} choices={["layout", "component"]} change={(value) => setKind(value as Placement["type"])} />
      <SelectBox label={kind === "layout" ? "Saved layout" : "Shared component"} value={choice?.id ?? ""}
        choices={library.length ? library.map(({ id, name }) => ({ value: id, label: name })) : [noChoice]} change={setSelected} />
      <button type="button" className="draft-button" disabled={!choice || document.placements.length >= 36} onClick={() => {
        if (choice) change({ ...document, placements: [...document.placements, { id: crypto.randomUUID(), type: kind, ref: choice.id }] });
      }}>Insert</button>
    </div>}
    {sample && <button type="button" className="draft-button" onClick={sample}>Use Customer Directory sample</button>}
  </DesignPanel>;
}

function UiBindings({ document, design, edit, change }: {
  document: UiDocument;
  design: DesignSystemDocument;
  edit: boolean;
  change: (next: UiDocument) => void;
}) {
  const [selected, setSelected] = useState("");
  const { ports, activeBindings, groups, issues } = resolveUi(document, design);
  const port = ports.find((item) => bindingKey(item) === selected) ?? ports[0];
  const key = port && bindingKey(port);
  const binding = document.bindings.find((item) => bindingKey(item) === key);
  const choices = port ? document.modules.flatMap((module) =>
    moduleMembers(module, port.kind).filter((member) => compatibleBinding(module, member, port.kind, port.component.kind, port.port))
      .map((member) => ({ value: `${module.id}:${member}`, label: `${module.name} · ${member}` }))) : [];
  const current = binding ? `${binding.module}:${binding.member}` : "";
  const nodes = [
    ...groups.map(({ id, name }) => ({ id: `placement:${id}`, label: name, detail: "Screen" })),
    ...document.modules.map(({ id, name, kind }) => ({ id: `module:${id}`, label: name, detail: kind })),
  ];
  const edges = activeBindings.map(({ placement, kind, port, module, member }) => kind === "input"
    ? { from: `module:${module}`, to: `placement:${placement}`, label: `${member} → ${port}` }
    : { from: `placement:${placement}`, to: `module:${module}`, label: `${port} → ${member}` });
  return <>
    <RelationDiagram label="Screen binding diagram" nodes={nodes} edges={edges} />
    <IssueList heading="Bindings needing review" issues={issues} />
    <DesignPanel title="Connect properties and actions">
      {port ? <>
        <SelectBox label="Component property or event" value={key}
          choices={ports.map((item) => ({ value: bindingKey(item),
            label: `${item.component.name} · ${item.name} (${item.kind})${item.required ? " · Required" : ""}`,
          }))} change={setSelected} />
        {edit ? <SelectBox label="Module output or action" value={choices.some(({ value }) => value === current) ? current : ""}
          choices={[noChoice, ...choices]} change={(value) => {
            const [module, member] = value.split(":");
            const bindings = document.bindings.filter((item) => bindingKey(item) !== key);
            if (module && member) bindings.push({ placement: port.placement, ...(port.slot && { slot: port.slot }),
              kind: port.kind, port: port.port, module, member });
            change({ ...document, bindings });
          }} />
          : <p className="design-muted">{choices.find(({ value }) => value === current)?.label ?? "No module binding recorded"}</p>}
      </> : <p className="design-muted">Insert a component or a layout that exposes properties or events.</p>}
      {edit && document.bindings.length !== activeBindings.length && <button type="button" className="draft-button"
        onClick={() => change({ ...document, bindings: activeBindings })}>Clear incompatible bindings</button>}
    </DesignPanel>
  </>;
}

function draftSettings(settings: NodeEditorProps["settings"], edit: boolean): UiSettings {
  const parsed = parseUiSettings(settings);
  if (parsed || !edit || !records(settings.document)) return parsed ?? {};
  // The workspace receives an unvalidated draft from its own form while typing.
  const draft = settings.document;
  if (draft.version !== 1 || typeof draft.name !== "string" || !Array.isArray(draft.placements) ||
    !Array.isArray(draft.modules) || !Array.isArray(draft.bindings)) return {};
  return { document: draft as unknown as UiDocument,
    ...(designRevision(settings.designRevision) && { designRevision: settings.designRevision }) };
}

export function UiNodeEditor(props: NodeEditorProps) {
  const [view, setView] = useState<"graph" | "screen">("graph");
  const graph = (props.settings.appGraph as unknown as AppGraph | undefined) ?? emptyAppGraph();
  return <>
    <div className="design-action-row" role="group" aria-label="UI App views">
      <button type="button" className="draft-button" aria-pressed={view === "graph"} onClick={() => setView("graph")}>App graph</button>
      <button type="button" className="draft-button" aria-pressed={view === "screen"} onClick={() => setView("screen")}>Screen composition</button>
    </div>
    {view === "graph" ? <AppComposer name={props.node.name} graph={graph} editable={props.edit}
      canExport={!!props.persisted && !!props.settings.appGraph}
      update={(next) => props.changeSettings({ ...props.settings, appGraph: next } as unknown as NodeSettings)} />
      : <ScreenComposition {...props} />}
  </>;
}

function ScreenComposition({ edit, settings, changeSettings, scope, node }: NodeEditorProps) {
  const { designRevision: revision, document: working } = draftSettings(settings, edit);
  const { tenant, project, environment } = scope ?? {};
  const designScope = tenant && project ? { tenant, project } : undefined;
  const apiScope: ApiArtifactScope | undefined = tenant && project && environment ? { tenant, project, environment } : undefined;
  const system = useUiDesign(designScope, revision);
  const document = working ?? emptyUi;
  const [view, setView] = useState<string>(tabs[0]);
  const [state, setState] = useState<PreviewState>("success");
  const [chosenRevision, chooseRevision] = useState(0);
  const [sampleIssue, setSampleIssue] = useState<string>();
  const [sampleLoading, setSampleLoading] = useState(false);
  const sampleRequest = useRef<AbortController | undefined>(undefined);
  const liveState = useRef({ settings, edit, tenant, project, environment });
  useEffect(() => { liveState.current = { settings, edit, tenant, project, environment }; }, [settings, edit, tenant, project, environment]);
  useEffect(() => () => { sampleRequest.current?.abort(); }, [tenant, project, environment, edit]);
  const design = system.selected?.revision === revision ? system.selected?.document ?? emptyDesignSystem : emptyDesignSystem;
  const candidate = edit ? system.candidate : null;
  const alternatives = system.revisions.filter((item) => item !== revision);
  const candidateRevision = alternatives.includes(chosenRevision) ? chosenRevision : Math.max(0, ...alternatives);
  const change = (next: UiDocument) => changeSettings({ ...settings, document: next, ...(revision && { designRevision: revision }) });
  const candidateIssues = candidate ? resolveUi(document, candidate.document).issues : [];
  const preview = usePreviewHttpFixtures(document.modules, apiScope);
  const useSample = edit && !candidate && !!revision && !!apiScope && !working?.placements.length && !working?.modules.length &&
    design.layouts.some(({ id }) => id === "customer-directory") && resolveUi(customerDirectoryUi(), design).issues.length === 0;

  async function sample() {
    if (!useSample || !apiScope || sampleLoading) return;
    const request = new AbortController();
    sampleRequest.current?.abort();
    sampleRequest.current = request;
    setSampleLoading(true);
    setSampleIssue(undefined);
    try {
      const artifact = await readApiArtifact(apiScope, sampleApiArtifactId, request.signal);
      if (request.signal.aborted || liveState.current.settings !== settings || !liveState.current.edit ||
        liveState.current.tenant !== tenant || liveState.current.project !== project || liveState.current.environment !== environment) return;
      const directory = artifact.operations.find(({ operationId }) => operationId === "listDirectoryEntries");
      if (!directory) throw new Error("The directory sample operation is unavailable.");
      change(customerDirectoryUi(operationPin(artifact.artifact, directory)));
    } catch (error) {
      if (!request.signal.aborted) setSampleIssue(error instanceof Error ? error.message : "The directory sample is unavailable.");
    } finally {
      if (sampleRequest.current === request) {
        sampleRequest.current = undefined;
        setSampleLoading(false);
      }
    }
  }

  return <section className="ui-node-editor" aria-label="UI node editor">
    <div className="design-toolbar">
      <span className="design-status">{revision ? `Design System revision ${revision}` : "Design System revision unselected"}</span>
      {edit && <>
        {alternatives.length > 0 && <SelectBox label="Design System revision to preview" value={String(candidateRevision)}
          choices={alternatives.map((item) => ({ value: String(item), label: `Revision ${item}` }))}
          change={(value) => chooseRevision(Number(value))} disabled={sampleLoading} />}
        <button type="button" className="draft-button" disabled={!candidateRevision || system.loading || sampleLoading}
          onClick={() => { void system.inspect(candidateRevision); }}>Preview revision</button>
        <button type="button" className="draft-button" disabled={system.loading || sampleLoading} onClick={system.refresh}>Check revisions</button>
      </>}
    </div>
    {(system.issue || sampleIssue) && <p className="design-notice" role="alert">{system.issue ?? sampleIssue}</p>}
    {!system.loading && !revision && !system.revisions.length &&
      <p className="design-muted">Save a revision in this project’s Design System to start composing a screen.</p>}
    {candidate && <DesignPanel title={`Previewing Design System revision ${candidate.revision}`}>
      <IssueList heading="Changes needing review" issues={candidateIssues} />
      {!candidateIssues.length && <p className="design-muted">The existing screen bindings are compatible with this revision.</p>}
      <div className="design-action-row">
        <button type="button" className="draft-button" onClick={system.cancel}>Cancel preview</button>
        <button type="button" className="draft-button" onClick={() => {
          system.adopted(candidate);
          changeSettings({ ...settings, document, designRevision: candidate.revision });
        }}>Adopt revision {candidate.revision}</button>
      </div>
    </DesignPanel>}
    <div className="ui-editor-split">
      <fieldset className="ui-editor-main" disabled={sampleLoading} aria-label="Screen authoring">
        {sampleLoading && <p role="status" className="design-muted">Loading directory sample…</p>}
        <EditorTabs tabs={tabs} active={view} onChange={setView} label="UI editor views" />
        <div hidden={view !== "Composition"}>
          <Composition document={document} design={design} edit={edit && !candidate} change={change}
            sample={useSample && !sampleLoading ? () => { void sample(); } : undefined} />
        </div>
        <div hidden={view !== "Modules"}><UiModules document={document} scope={apiScope} edit={edit && !candidate} change={change} /></div>
        <div hidden={view !== "Bindings"}><UiBindings document={document} design={design} edit={edit && !candidate} change={change} /></div>
      </fieldset>
      <DesignPanel title="Isolated preview">
        <SelectBox label="Fixture response" value={state} choices={fixtureStates} change={(value) => setState(value as PreviewState)} />
        <IssueList heading="Preview fixture status" issues={preview.issues} />
        <ScreenPreview title={`${node.name} isolated preview`} document={document}
          design={candidate?.document ?? design} state={state} httpFixtures={preview.fixtures} />
      </DesignPanel>
    </div>
  </section>;
}
