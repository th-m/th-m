import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChevronDown, Layers3, Pencil, TriangleAlert } from "lucide-react";
import { DraftView } from "./draft-editor";
import type { DraftActivity } from "./draft-editor";
import type { EnvironmentGraph, GraphResponse, GraphSelection } from "./graph-data";
import { displayName, tenantNames } from "./graph-model";
import { GraphView } from "./graph-view";
import { hostedDemo } from "./hosted-demo";
import { readGraph, useLiveGraph } from "./live-graph";
import { idleActivity } from "./data-link-panel";
import { databaseDraftType } from "./draft-catalog";
import { readNodeNames } from "./node-editors/editor-data";
import type { NodeTarget, OpenNode } from "./node-inspection";
import "@xyflow/react/style.css";
import "./styles.css";
import "./draft-editor.css";
import "./erd-editor.css";
import "./graph-chrome.css";
import "./node-editors.css";

const NodeEditorWorkspace = lazy(() => import("./node-editors/workspace").then(({ NodeEditorWorkspace }) => ({ default: NodeEditorWorkspace })));
const emptyNodeNames: Readonly<Record<string, string>> = {};
const DataView = lazy(() => import("./erd-editor").then(({ DataView }) => ({ default: DataView })));
const DatabaseRead = lazy(() => import("./database-views").then(({ DatabaseRead }) => ({ default: DatabaseRead })));
const ErdMiniature = lazy(() => import("./database-views").then(({ ErdMiniature }) => ({ default: ErdMiniature })));
const OntologyView = lazy(() => import("./ontology-view").then(({ OntologyView }) => ({ default: OntologyView })));
const DesignSystemView = lazy(() => import("./design-system/view").then(({ DesignSystemView }) => ({ default: DesignSystemView })));

function Picker({ label, value, options, onChange, disabled }: {
  label: string;
  value?: string;
  options: Array<{ id: string; name: string }>;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="picker">
      <span>{label}</span>
      <span className="select-wrap">
        <select aria-label={label} value={value ?? ""} onChange={(event) => onChange(event.target.value)}
          disabled={disabled || options.length === 0}>
          {options.length === 0 && <option value="">—</option>}
          {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
    </label>
  );
}

type GraphViewMode = "live" | "draft";
type ProjectWorkspace = "ontology" | "design-system";

function App() {
  const [request, setRequest] = useState<GraphSelection>({});
  const [result, setResult] = useState<GraphResponse>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<GraphViewMode>("live");
  const [draftSource, setDraftSource] = useState<EnvironmentGraph>();
  const [promotedRevision, setPromotedRevision] = useState<number>();
  const [layer, setLayer] = useState<"infrastructure" | "database" | ProjectWorkspace>("infrastructure");
  const [openedWorkspaces, setOpenedWorkspaces] = useState<Partial<Record<ProjectWorkspace, boolean>>>({});
  const [dataOpened, setDataOpened] = useState(false);
  const [editingData, setEditingData] = useState(false);
  const [nodeTarget, setNodeTarget] = useState<NodeTarget>();
  const [editingNodes, setEditingNodes] = useState(false);
  const [nodeActivity, setNodeActivity] = useState(idleActivity);
  const [names, setNames] = useState<{ key: string; values: Record<string, string> }>();
  const [namesAttempt, setNamesAttempt] = useState(0);
  const returnFocus = useRef<HTMLElement | undefined>(undefined);
  const [draftActivity, setDraftActivity] = useState<DraftActivity>({ dirty: false, saving: false });
  const [dataActivity, setDataActivity] = useState(idleActivity);
  const [linkActivity, setLinkActivity] = useState(idleActivity);
  const [ontologyActivity, setOntologyActivity] = useState(idleActivity);
  const [designActivity, setDesignActivity] = useState(idleActivity);
  const activities = [nodeActivity, draftActivity, dataActivity, linkActivity, ontologyActivity, designActivity];
  const saving = activities.some((activity) => activity.saving);
  const dirty = activities.some((activity) => activity.dirty);

  useEffect(() => {
    if (!dirty && !saving) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, saving]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);

    async function load() {
      try {
        const data = await readGraph(request, controller.signal);
        if (!controller.signal.aborted) setResult(data);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : "The graph could not load. Try again.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [request, attempt]);

  const selection = (loading || error) && request.tenant ? request : result?.selection;
  const catalog = result?.catalog ?? [];
  const tenant = catalog.find((row) => row.slug === selection?.tenant);
  const project = tenant?.projects.find((row) => row.id === selection?.project);
  const graph = result?.graph;
  const committed = result?.selection;
  const isOntology = layer === "ontology";
  const isDesignSystem = layer === "design-system";
  const isDatabase = layer === "database";
  const isInfrastructure = layer === "infrastructure";
  const hasEnvironmentControls = isInfrastructure || isDatabase;
  const scope = committed?.tenant && committed.project
    ? { tenant: committed.tenant, project: committed.project, environment: committed.environment }
    : undefined;
  const namesTenant = committed?.tenant;
  const namesProject = committed?.project;
  const namesEnvironment = committed?.environment;
  const namesKey = JSON.stringify([namesTenant, namesProject, namesEnvironment]);
  const nodeNames = names?.key === namesKey ? names.values : emptyNodeNames;
  const expandedNode = isInfrastructure && nodeTarget;
  const liveVisible = isInfrastructure && view === "live" && !expandedNode && !loading && !error;
  const { graph: liveGraph, stale } = useLiveGraph(graph, liveVisible);
  const erdPreview = scope && <Suspense fallback={<p>Loading ERD…</p>}><ErdMiniature scope={scope} /></Suspense>;
  const refresh = () => setAttempt((value) => value + 1);

  useEffect(() => {
    if (hostedDemo || !namesTenant || !namesProject || !namesEnvironment) return;
    const controller = new AbortController();
    const editorScope = { tenant: namesTenant, project: namesProject, environment: namesEnvironment };
    let reading = false;
    async function update() {
      if (reading || document.hidden) return;
      reading = true;
      try {
        const values = await readNodeNames(editorScope, AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]));
        if (controller.signal.aborted) return;
        setNames((current) => current?.key === namesKey && JSON.stringify(current.values) === JSON.stringify(values)
          ? current : { key: namesKey, values });
      } catch {
        // The last known names remain visible while graph data refreshes independently.
      } finally {
        reading = false;
      }
    }
    void update();
    const timer = window.setInterval(update, 20_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [namesTenant, namesProject, namesEnvironment, namesKey, namesAttempt]);

  const savedNodeName = useCallback((id: string, name: string) => {
    setNames((current) => ({ key: namesKey, values: { ...(current?.key === namesKey ? current.values : {}), [id]: name } }));
    setNamesAttempt((n) => n + 1);
  }, [namesKey]);

  const savedProjectName = useCallback((projectId: string, displayName: string) => {
    const updateName = (current: EnvironmentGraph | null | undefined) =>
      current?.project.id === projectId ? { ...current, project: { ...current.project, displayName } } : current;
    setResult((current) => current && ({
      ...current,
      catalog: current.catalog.map((entry) => ({
        ...entry, projects: entry.projects.map((project) => project.id === projectId ? { ...project, displayName } : project),
      })),
      graph: updateName(current.graph) ?? null,
    }));
    setDraftSource((current) => updateName(current) ?? undefined);
  }, []);

  function leaveNode() {
    return !saving && (!nodeActivity.dirty || window.confirm("Discard unsaved node editor changes?"));
  }

  function returnToGraph(skipGuard = false) {
    if (!skipGuard && !leaveNode()) return false;
    setLayer("infrastructure");
    setNodeTarget(undefined);
    const previous = returnFocus.current;
    returnFocus.current = undefined;
    if (previous) requestAnimationFrame(() => previous.isConnected && previous.focus({ preventScroll: true }));
    return true;
  }

  function selectConnection(id: string) {
    const reveal = nodeTarget?.reveal;
    if (!returnToGraph()) return;
    if (reveal) requestAnimationFrame(() => reveal(id));
  }

  function openProjectWorkspace(workspace: ProjectWorkspace) {
    if (!leaveNode()) return;
    setNodeTarget(undefined);
    returnFocus.current = undefined;
    setOpenedWorkspaces((opened) => opened[workspace] ? opened : { ...opened, [workspace]: true });
    setLayer(workspace);
  }

  const openNode: OpenNode = (target, edit = false, focus) => {
    returnFocus.current = focus;
    setNodeTarget(target);
    const editing = editingNodes || edit;
    if (edit) setEditingNodes(true);
    if (target.blockType === databaseDraftType) {
      setLayer("database");
      setEditingData(editing);
      if (editing) setDataOpened(true);
    }
  };

  function changeView(next: GraphViewMode) {
    if (!leaveNode()) return false;
    if (view === "draft") {
      if (draftActivity.dirty && !window.confirm("Discard unsaved draft edits?")) return false;
      setDraftActivity({ dirty: false, saving: false });
    }
    returnToGraph(true);
    setPromotedRevision(undefined);
    setDraftSource(next === "draft" ? liveGraph ?? undefined : undefined);
    setView(next);
    setEditingNodes(next === "draft");
    return true;
  }

  function chooseScope(next: GraphSelection) {
    if (saving) return;
    const sameProject = next.tenant === committed?.tenant && next.project === committed?.project;
    const projectHasEdits = dataActivity.dirty || ontologyActivity.dirty || designActivity.dirty;
    if ((nodeActivity.dirty || draftActivity.dirty || linkActivity.dirty || (!sameProject && projectHasEdits))
      && !window.confirm("Discard unsaved edits for the selection you are leaving?")) return;
    setDraftSource(undefined);
    setPromotedRevision(undefined);
    setNodeTarget(undefined);
    if (isDatabase) setLayer("infrastructure");
    returnFocus.current = undefined;
    setDraftActivity(idleActivity);
    setLinkActivity(idleActivity);
    if (!sameProject) {
      setDataActivity(idleActivity);
      setOntologyActivity(idleActivity);
      setDesignActivity(idleActivity);
      setDataOpened(false);
    }
    setLoading(true);
    setRequest(next);
  }

  function showPromotion(revision: number) {
    setDraftActivity({ dirty: false, saving: false });
    setPromotedRevision(revision);
    setDraftSource(undefined);
    setView("live");
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><span><Layers3 size={19} aria-hidden="true" /></span>App Platform</div>
        <div className="topbar-tools">
          <Picker label="Tenant" value={selection?.tenant} options={catalog.map(({ slug }) => ({
            id: slug, name: tenantNames[slug] ?? slug,
          }))} disabled={saving} onChange={(slug) => chooseScope({ tenant: slug })} />
          <div className="topbar-app">
            <Picker label="Project" value={selection?.project} options={(tenant?.projects ?? []).map(({ id, displayName }) => ({
              id, name: displayName,
            }))} disabled={saving || loading} onChange={(id) => chooseScope({ tenant: tenant?.slug, project: id })} />
            <div className="local-label"><span />{hostedDemo ? "Hosted demo" : import.meta.env.MODE === "amplify" ? "Hosted editor" : "Local demo"}</div>
          </div>
        </div>
      </header>
      <main>
        <div className="explorer-shell">
          <div className="workspace-bar explorer-toolbar" role="group" aria-label="Workspace toolbar">
            <div className="layer-switch" role="group" aria-label="Workspace">
              <button type="button" aria-pressed={hasEnvironmentControls} onClick={() => returnToGraph()}>Infrastructure</button>
              {!hostedDemo && <>
                <button type="button" aria-pressed={isOntology} onClick={() => openProjectWorkspace("ontology")}>Ontology</button>
                <button type="button" aria-pressed={isDesignSystem} onClick={() => openProjectWorkspace("design-system")}>Design System</button>
              </>}
            </div>
            {hasEnvironmentControls && <Picker label="Environment" value={selection?.environment} options={(project?.environments ?? []).map((name) => ({
              id: name, name: displayName(name),
            }))} disabled={saving || loading} onChange={(name) => chooseScope({
              tenant: tenant?.slug, project: project?.id, environment: name,
            })} />}
            {hasEnvironmentControls && (view === "draft" || editingNodes) && (
              <button className="draft-button mode-button" type="button" disabled={saving}
                onClick={() => changeView("live")}>View live</button>
            )}
            {liveVisible && liveGraph &&
              <button className="draft-button mode-button" type="button" onClick={() => changeView("draft")}>
                <Pencil size={15} aria-hidden="true" /> Edit draft
              </button>}
            {liveVisible && liveGraph && (stale
              ? <span className="graph-count graph-stale" role="status" title="Showing the last available graph.">Live updates delayed</span>
              : <span className="graph-count">{liveGraph.resources.length} nodes · 0 connections</span>)}
          </div>
          {isInfrastructure && view === "live" && promotedRevision !== undefined &&
            <p role="status" className="topology-feedback">Promoted draft revision {promotedRevision}.</p>}
          {loading && <section className="message" role="status">{isInfrastructure ? "Loading environment graph…" : "Loading project selection…"}</section>}
          {!loading && error && <section className="message">
              <TriangleAlert size={25} aria-hidden="true" />
              <div role="alert"><h2>Could not load the graph</h2><p>{error}</p></div>
              <button type="button" onClick={refresh}>Try again</button>
            </section>}
          {(isDatabase || expandedNode) && scope && <nav className="node-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => returnToGraph()}>Infrastructure</button><span aria-hidden="true">›</span>
            {view === "draft" && <><span>Draft</span><span aria-hidden="true">›</span></>}
            <span aria-current="page">{nodeTarget ? nodeNames[nodeTarget.id] ?? nodeTarget.name : "Database"}</span>
          </nav>}
          <div className="workspace-layer" hidden={!liveVisible}>
            {liveGraph ? <GraphView key={liveGraph.environment.id} graph={liveGraph} onOpen={openNode} promotedRevision={promotedRevision} nodeNames={nodeNames} />
              : <section className="message" role="status">No environments are available for this selection.</section>}
          </div>
          {view === "draft" && graph && <div className="workspace-layer" hidden={!isInfrastructure || !!expandedNode || loading || !!error}>
            <DraftView key={graph.environment.id} graph={draftSource ?? graph} onActivity={setDraftActivity}
              onPromoted={showPromotion} onOpen={openNode} erdPreview={erdPreview} nodeNames={nodeNames} />
          </div>}
          {expandedNode && scope && !loading && !error && <Suspense fallback={<section className="message" role="status">Opening node…</section>}>
            <NodeEditorWorkspace key={`${namesKey}:${view}:${expandedNode.id}`} scope={scope} mode={view} node={expandedNode}
              initiallyEditing={editingNodes} onBeginEditing={() => setEditingNodes(true)} projectedName={nodeNames[expandedNode.id]} onName={savedNodeName} onActivity={setNodeActivity} select={selectConnection} />
          </Suspense>}
          {openedWorkspaces.ontology && <div className="workspace-layer" hidden={!isOntology || loading || !!error}>
            {scope ? <Suspense fallback={<section className="message" role="status">Loading ontology…</section>}>
              <OntologyView key={JSON.stringify([scope.tenant, scope.project])} tenant={scope.tenant} project={scope.project}
                onActivity={setOntologyActivity} onProjectName={savedProjectName} />
            </Suspense> : <section className="message" role="status">Choose a project to open its Ontology.</section>}
          </div>}
          {openedWorkspaces["design-system"] && <div className="workspace-layer" hidden={!isDesignSystem || loading || !!error}>
            {scope ? <Suspense fallback={<section className="message" role="status">Loading Design System…</section>}>
              <DesignSystemView key={JSON.stringify([scope.tenant, scope.project])} tenant={scope.tenant} project={scope.project}
                onActivity={setDesignActivity} />
            </Suspense> : <section className="message" role="status">Choose a project to open its Design System.</section>}
          </div>}
          {isDatabase && editingData && nodeTarget && scope && !loading && !error &&
            <Suspense fallback={null}><NodeEditorWorkspace key={`${namesKey}:${view}:${nodeTarget.id}`}
              scope={scope} mode={view} node={nodeTarget} initiallyEditing nameOnly projectedName={nodeNames[nodeTarget.id]} onName={savedNodeName} onActivity={setNodeActivity} /></Suspense>}
          {isDatabase && !editingData && !loading && !error && scope &&
            <Suspense fallback={<section className="message" role="status">Loading database…</section>}>
              <DatabaseRead key={JSON.stringify(scope)} scope={scope} node={nodeTarget && { ...nodeTarget, name: nodeNames[nodeTarget.id] ?? nodeTarget.name }} selectConnection={selectConnection}
                onEdit={() => { setEditingNodes(true); setDataOpened(true); setEditingData(true); }} />
            </Suspense>}
          {dataOpened && <div className="workspace-layer" hidden={!isDatabase || !editingData || loading || !!error}>
            {committed?.tenant && committed.project
              ? <Suspense fallback={<section className="message" role="status">Loading data model…</section>}>
                {isDatabase && editingData && <button type="button" className="draft-button data-read-action" disabled={saving} onClick={() => { if (leaveNode()) setEditingData(false); }}>Read</button>}
                <DataView key={JSON.stringify([committed.tenant, committed.project])} tenant={committed.tenant} project={committed.project}
                  environment={committed.environment} active={isDatabase && editingData && !loading && !error}
                  onActivity={setDataActivity} onLinkActivity={setLinkActivity} nodeId={nodeTarget?.id} />
              </Suspense>
              : <section className="message" role="status">No projects are available for this selection.</section>}
          </div>}
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
