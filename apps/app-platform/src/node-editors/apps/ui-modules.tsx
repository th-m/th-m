import { useEffect, useState } from "react";
import { DesignPanel, FlagBox, SelectBox, TextBox } from "../../design-system/controls";
import { designId } from "../../design-system/document";
import { listApiArtifacts, readApiArtifact, sampleApiArtifactId } from "./api-data";
import type { ApiArtifactDetail, ApiArtifactScope, ApiArtifactSummary, ApiOperation } from "./api-data";
import { moduleKinds } from "./ui-document";
import type { HttpModule, ModuleKind, OperationPin, UiDocument, UiModule } from "./ui-document";

const emptyChoice = { value: "", label: "None" };

export function operationPin(artifact: ApiArtifactSummary, operation: ApiOperation): OperationPin {
  return {
    artifactId: artifact.id, sha256: artifact.sha256, operationId: operation.operationId,
    inputFingerprint: operation.inputFingerprint, outputFingerprint: operation.outputFingerprint,
  };
}

export function sameOperationPin(previous: OperationPin | undefined, next: OperationPin) {
  return previous?.artifactId === next.artifactId && previous.sha256 === next.sha256 &&
    previous.operationId === next.operationId && previous.inputFingerprint === next.inputFingerprint &&
    previous.outputFingerprint === next.outputFingerprint;
}

export function contractIssue(pin: OperationPin, artifact: ApiArtifactDetail) {
  if (artifact.artifact.id !== pin.artifactId) return "The approved artifact does not match this pin.";
  const operation = artifact.operations.find(({ operationId }) => operationId === pin.operationId);
  if (!operation) return "The pinned operation was removed from the current contract.";
  const changedInput = pin.inputFingerprint !== operation.inputFingerprint;
  const changedOutput = pin.outputFingerprint !== operation.outputFingerprint;
  if (changedInput && changedOutput) return "The operation’s input and output schemas changed.";
  if (changedInput) return "The operation’s input schema changed.";
  if (changedOutput) return "The operation’s output schema changed.";
  if (pin.sha256 !== artifact.artifact.sha256) return "The approved artifact revision changed. This operation’s schema still matches.";
}

type Verification = { id: string; name: string; fixture?: "directory"; issue?: string };
type PinnedModule = { id: string; name: string; operation: OperationPin };

export function httpFixture(pin: OperationPin, detail: ApiArtifactDetail): "directory" | undefined {
  if (contractIssue(pin, detail) || !detail.artifact.sample || pin.artifactId !== sampleApiArtifactId ||
    pin.operationId !== "listDirectoryEntries" ||
    detail.operations.find(({ operationId }) => operationId === pin.operationId)?.method.toUpperCase() !== "GET") return;
  return "directory";
}

export function usePreviewHttpFixtures(modules: UiModule[], scope: ApiArtifactScope | undefined) {
  const { tenant, project, environment } = scope ?? {};
  const pins = modules.flatMap((module) => module.kind === "http" && module.operation
    ? [{ id: module.id, name: module.name, operation: module.operation }] : []);
  const requestKey = JSON.stringify(pins);
  const [verified, setVerified] = useState<{ key: string; modules: Verification[] }>();
  const key = JSON.stringify([tenant, project, environment, requestKey]);
  const rows = verified?.key === key ? verified.modules : undefined;
  useEffect(() => {
    if (!tenant || !project || !environment) return;
    const request = new AbortController();
    const inputs: PinnedModule[] = JSON.parse(requestKey);
    if (!inputs.length) return;
    const lookups = new Map<string, Promise<ApiArtifactDetail>>();
    Promise.all(inputs.map(async ({ id, name, operation }): Promise<Verification> => {
      let lookup = lookups.get(operation.artifactId);
      if (!lookup) {
        lookup = readApiArtifact({ tenant, project, environment }, operation.artifactId, request.signal);
        lookups.set(operation.artifactId, lookup);
      }
      try {
        const detail = await lookup;
        const issue = contractIssue(operation, detail);
        if (issue) return { id, name, issue };
        const fixture = httpFixture(operation, detail);
        return fixture ? { id, name, fixture } : { id, name, issue: "No response fixture is configured for this operation." };
      } catch {
        return { id, name, issue: "The pinned contract could not be verified." };
      }
    })).then((modules) => {
      if (!request.signal.aborted) setVerified({ key, modules });
    });
    return () => request.abort();
  }, [tenant, project, environment, key, requestKey]);
  const fixtures: Record<string, "directory"> = Object.fromEntries((rows ?? []).flatMap(({ id, fixture }) =>
    fixture ? [[id, fixture] as const] : []));
  const issues = modules.flatMap((module) => module.kind === "http" && !module.operation ? [`${module.name} · No approved operation pinned.`] : []);
  if (rows) issues.push(...rows.flatMap(({ name, issue }) => issue ? [`${name} · ${issue}`] : []));
  else if (pins.length) issues.push(scope ? "Checking pinned contracts for preview…" : "Cannot verify pinned contracts without an environment.");
  return { fixtures, issues };
}

function HttpEditor({ module, modules, scope, edit, change }: {
  module: HttpModule; modules: UiModule[]; scope?: ApiArtifactScope; edit: boolean; change: (next: UiModule) => void;
}) {
  const [artifacts, setArtifacts] = useState<ApiArtifactSummary[]>([]);
  const [activeArtifact, setArtifact] = useState(module.operation?.artifactId ?? "");
  const [activeOperation, setOperation] = useState(module.operation?.operationId ?? "");
  const [detail, setDetail] = useState<ApiArtifactDetail>();
  const [issue, setIssue] = useState<string>();
  const [listIssue, setListIssue] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const { tenant, project, environment } = scope ?? {};
  const pin = module.operation;
  useEffect(() => {
    if (!tenant || !project || !environment) return;
    const request = new AbortController();
    listApiArtifacts({ tenant, project, environment }, request.signal).then((rows) => {
      if (!request.signal.aborted) { setArtifacts(rows); setListIssue(undefined); }
    }).catch((error: unknown) => {
      if (!request.signal.aborted) setListIssue(error instanceof Error ? error.message : "Approved API artifacts are unavailable.");
    });
    return () => request.abort();
  }, [tenant, project, environment, refresh]);
  useEffect(() => {
    if (!tenant || !project || !environment || !activeArtifact) return;
    const request = new AbortController();
    readApiArtifact({ tenant, project, environment }, activeArtifact, request.signal).then((loaded) => {
      if (!request.signal.aborted) { setDetail(loaded); setIssue(undefined); }
    }).catch((error: unknown) => {
      if (!request.signal.aborted) {
        setDetail(undefined);
        setIssue(error instanceof Error ? error.message : "The approved API artifact is unavailable.");
      }
    });
    return () => request.abort();
  }, [tenant, project, environment, activeArtifact, refresh]);

  const preview = detail?.artifact.id === activeArtifact ? detail : undefined;
  const operation = preview?.operations.find(({ operationId }) => operationId === activeOperation);
  const nextPin = preview && operation && operationPin(preview.artifact, operation);
  const stale = pin && preview?.artifact.id === pin.artifactId ? contractIssue(pin, preview) : undefined;
  const visibleArtifacts = artifacts.some(({ id }) => id === activeArtifact)
    ? artifacts : activeArtifact ? [{ id: activeArtifact, label: activeArtifact }, ...artifacts] : artifacts;
  const visibleOperations = preview?.operations.map((row) => ({
    value: row.operationId, label: `${row.operationId} · ${row.method} ${row.path}`,
  })) ?? [];
  const sourceOptions = modules.flatMap((item) => item.kind !== "http" && typeof item.initial === "string"
    ? [{ value: item.id, label: item.name }] : []);
  return <>
    {pin ? <div className="design-panel">
      <strong>{pin.operationId}</strong>
      <small className="design-muted">{pin.artifactId} · SHA-256 {pin.sha256}</small>
      {stale && <p role="status" className="design-notice">{stale} Review the contract before updating the pin.</p>}
      {activeArtifact === pin.artifactId && issue && <p role="status" className="design-notice">The pinned artifact cannot be verified. {issue}</p>}
      <div className="design-action-row">
        <button type="button" className="draft-button" onClick={() => {
          setArtifact(pin.artifactId); setOperation(pin.operationId); setRefresh((value) => value + 1);
        }}>Check pinned contract</button>
      </div>
    </div> : <p className="design-muted">No API operation pinned.</p>}
    {edit && <>
      <SelectBox label="Approved API artifact" value={activeArtifact}
        choices={[{ value: "", label: "Choose an artifact" }, ...visibleArtifacts.map(({ id, label }) => ({ value: id, label }))]}
        change={(id) => { setArtifact(id); setOperation(""); setIssue(undefined); }} />
      <SelectBox label="API operation" value={operation ? operation.operationId : ""}
        choices={[{ value: "", label: "Choose an operation" }, ...visibleOperations]} change={setOperation} disabled={!preview} />
      {(listIssue || (issue && activeArtifact !== pin?.artifactId)) && <p role="status" className="design-notice">{listIssue || issue}</p>}
      <div className="design-action-row">
        <button type="button" className="draft-button" disabled={!nextPin || sameOperationPin(pin, nextPin)}
          onClick={() => { if (nextPin) change({ ...module, operation: nextPin }); }}>Pin operation</button>
        {pin && <button type="button" className="draft-button" onClick={() => {
          const { operation: _previous, ...rest } = module;
          change(rest);
        }}>Remove operation pin</button>}
      </div>
      <SelectBox label="Search input module" value={module.source ?? ""} choices={[emptyChoice, ...sourceOptions]} change={(source) => {
        const { source: _previous, ...rest } = module;
        change(source ? { ...rest, source } : rest);
      }} />
    </>}
  </>;
}

function StorageEditor({ module, edit, change }: { module: Exclude<UiModule, HttpModule>; edit: boolean; change: (next: UiModule) => void }) {
  return edit ? <>
    <TextBox label="Storage key" maxLength={64} value={module.storageKey} change={(storageKey) => change({ ...module, storageKey })} />
    <SelectBox label="Stored value type" value={typeof module.initial === "boolean" ? "boolean" : "text"}
      choices={["text", "boolean"]} change={(type) => change({ ...module, initial: type === "boolean" ? false : "" })} />
    {typeof module.initial === "boolean" ? <FlagBox label="Initial value" checked={module.initial}
      change={(initial) => change({ ...module, initial })} />
      : <TextBox label="Initial value" maxLength={160} value={module.initial} change={(initial) => change({ ...module, initial })} />}
    {!designId(module.storageKey) && <p className="design-notice">Use letters, numbers, hyphens, or underscores in the key.</p>}
  </> : <p className="design-muted">Key {module.storageKey} · Initial value {String(module.initial)}</p>;
}

export function UiModules({ document, scope, edit, change }: {
  document: UiDocument;
  scope?: ApiArtifactScope;
  edit: boolean;
  change: (next: UiDocument) => void;
}) {
  const [selectedId, select] = useState("");
  const [nextKind, setKind] = useState<ModuleKind>("localStorage");
  const current = document.modules.find(({ id }) => id === selectedId) ?? document.modules[0];
  const update = (module: UiModule) => {
    change({
      ...document,
      modules: document.modules.map((item) => item === current ? module :
        item.kind === "http" && item.source === module.id && module.kind !== "http" && typeof module.initial !== "string"
          ? { id: item.id, name: item.name, kind: item.kind, ...(item.operation && { operation: item.operation }) } : item),
    });
  };
  return <div className="design-editor-split">
    <DesignPanel title="Modules">
      <ul className="design-list">{document.modules.map((module) => <li key={module.id}>
        <button type="button" className="draft-button" aria-pressed={module === current} onClick={() => select(module.id)}>
          {module.name} <small>{module.kind}</small>
        </button>
      </li>)}</ul>
      {edit && <div className="design-row">
        <SelectBox label="Module kind" choices={moduleKinds} value={nextKind} change={(type) => setKind(type as ModuleKind)} />
        <button type="button" className="draft-button" disabled={document.modules.length >= 24} onClick={() => {
          const id = crypto.randomUUID();
          const module: UiModule = nextKind === "http" ? { id, name: "API request", kind: "http" }
            : { id, name: `${nextKind} value`, kind: nextKind, storageKey: `value-${id.slice(0, 8)}`, initial: "" };
          change({ ...document, modules: [...document.modules, module] });
          select(id);
        }}>Add module</button>
      </div>}
    </DesignPanel>
    <DesignPanel title={current?.name || "Module details"}>
      {current ? <>
        {edit && <TextBox label="Module name" value={current.name} change={(name) => update({ ...current, name })} />}
        {current.kind === "http" ? <HttpEditor key={current.id} module={current}
          modules={document.modules} scope={scope} edit={edit} change={update} />
          : <StorageEditor key={current.id} module={current} edit={edit} change={update} />}
        {edit && <button type="button" className="draft-button" onClick={() => change({
          ...document,
          modules: document.modules.filter((module) => module !== current).map((module) => {
            if (module.kind !== "http" || module.source !== current.id) return module;
            const { source: _previous, ...rest } = module;
            return rest;
          }),
          bindings: document.bindings.filter(({ module }) => module !== current.id),
        })}>Remove module</button>}
      </> : <p className="design-muted">Add a browser storage or API module to expose state and actions.</p>}
    </DesignPanel>
  </div>;
}
