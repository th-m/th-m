import { useEffect, useState } from "react";
import type { NodeEditorProps } from "../contract.ts";
import {
  isApiArtifactDigest, isApiArtifactId, listApiArtifacts, readApiArtifact, type ApiArtifactDetail,
  type ApiArtifactScope, type ApiArtifactSummary, type ApiJson, type ApiOperation,
} from "./api-data.ts";
import "./api.css";

type LoadResult<T> = { value: T; error?: never } | { value?: never; error: string };

export function ApiNodeEditor({ edit, settings, changeSettings, scope }: NodeEditorProps) {
  if (!scope?.environment) {
    return <p className="node-editor-empty">Choose an environment to view its API artifacts.</p>;
  }
  const { tenant, project, environment } = scope;
  const artifactId = isApiArtifactId(settings.artifactId) ? settings.artifactId : "";
  const expectedDigest = isApiArtifactDigest(settings.artifactSha256) ? settings.artifactSha256 : undefined;
  return <ApiArtifactWorkspace
    key={JSON.stringify([tenant, project, environment])}
    scope={{ tenant, project, environment }}
    artifactId={artifactId}
    expectedDigest={expectedDigest}
    edit={edit}
    onChange={(choice) => changeSettings(choice ? { artifactId: choice.id, artifactSha256: choice.sha256 } : {})}
  />;
}

function choiceKey({ id, sha256 }: Pick<ApiArtifactSummary, "id" | "sha256">) {
  return id + ":" + sha256;
}

function ApiArtifactWorkspace({ scope, artifactId, expectedDigest, edit, onChange }: {
  scope: ApiArtifactScope;
  artifactId: string;
  expectedDigest?: string;
  edit: boolean;
  onChange: (artifact?: ApiArtifactSummary) => void;
}) {
  const { tenant, project, environment } = scope;
  const [choices, setChoices] = useState<LoadResult<ApiArtifactSummary[]>>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!edit) return;
    const cancellation = new AbortController();
    listApiArtifacts({ tenant, project, environment }, cancellation.signal).then(
      (value) => { if (!cancellation.signal.aborted) setChoices({ value }); },
      (error: Error) => { if (!cancellation.signal.aborted) setChoices({ error: error.message }); },
    );
    return () => cancellation.abort();
  }, [tenant, project, environment, edit, refresh]);

  const options = choices?.value ?? [];
  const selected = options.find(({ id, sha256 }) => id === artifactId && (expectedDigest === undefined || expectedDigest === sha256));
  const current = selected ? choiceKey(selected) : artifactId;
  return <section className="api-workspace" aria-label="API contract">
    {edit && <div className="api-artifact-picker">
      <label>
        Approved API artifact
        <select value={current} onChange={(event) => {
          const option = event.currentTarget.value;
          onChange(options.find((entry) => choiceKey(entry) === option));
        }} disabled={!choices}>
          <option value="">No artifact selected</option>
          {artifactId && !selected && <option value={artifactId} disabled>
            {artifactId}{choices ? " (saved version unavailable)" : ""}
          </option>}
          {options.map((option) => <option key={option.id} value={choiceKey(option)}>
            {option.label}{option.sample ? " (sample)" : ""}
          </option>)}
        </select>
      </label>
      {choices?.error && <div className="api-load-message">
        <p role="alert">{choices.error}</p>
        <button type="button" className="draft-button" onClick={() => {
          setChoices(undefined);
          setRefresh((count) => count + 1);
        }}>Retry artifact list</button>
      </div>}
    </div>}
    {artifactId ? <ApiArtifactReader
      key={choiceKey({ id: artifactId, sha256: expectedDigest ?? "" })}
      scope={scope} artifactId={artifactId} expectedDigest={expectedDigest}
    /> :
      <p className="node-editor-empty">No API artifact is attached to this node.</p>}
  </section>;
}

function ApiArtifactReader({ scope, artifactId, expectedDigest }: {
  scope: ApiArtifactScope;
  artifactId: string;
  expectedDigest?: string;
}) {
  const { tenant, project, environment } = scope;
  const [result, setResult] = useState<LoadResult<ApiArtifactDetail>>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const cancellation = new AbortController();
    readApiArtifact({ tenant, project, environment }, artifactId, cancellation.signal).then(
      (value) => { if (!cancellation.signal.aborted) setResult({ value }); },
      (error: Error) => { if (!cancellation.signal.aborted) setResult({ error: error.message }); },
    );
    return () => cancellation.abort();
  }, [tenant, project, environment, artifactId, refresh]);

  if (!result) return <p className="node-editor-empty" role="status">Loading API contract…</p>;
  if (result.error !== undefined) return <div className="api-load-message">
    <p role="alert">{result.error}</p>
    <button type="button" className="draft-button" onClick={() => {
      setResult(undefined);
      setRefresh((count) => count + 1);
    }}>Retry contract</button>
  </div>;
  if (expectedDigest !== undefined && result.value.artifact.sha256 !== expectedDigest) {
    return <p className="node-editor-empty" role="alert">The saved artifact version is unavailable. Choose an approved version in Edit to update it.</p>;
  }
  return <ApiContract contract={result.value} />;
}

function ApiContract({ contract }: { contract: ApiArtifactDetail }) {
  const { artifact, openapi, operations, schemas, securitySchemes, title, version } = contract;
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const search = query.trim().toLowerCase();
  const visible = operations.filter(({ operationId, method, path, summary }) =>
    [operationId, method, path, summary].some((text) => text.toLowerCase().includes(search))
  );
  const operation = visible.find(({ operationId }) => operationId === selected) ?? visible[0];
  return <>
    <header className="api-contract-header">
      <div>
        <h2>{title}</h2>
        <p>Version {version} · OpenAPI {openapi}{artifact.sample ? " · Sample artifact" : ""} · Source <code title={artifact.revision}>{artifact.revision.slice(0, 12)}</code></p>
      </div>
      <details>
        <summary>Source provenance</summary>
        <dl className="api-provenance">
          <dt>Repository</dt><dd><code>{artifact.repository}</code></dd>
          <dt>Revision</dt><dd><code>{artifact.revision}</code></dd>
          <dt>Path</dt><dd><code>{artifact.path}</code></dd>
          <dt>SHA-256</dt><dd><code>{artifact.sha256}</code></dd>
        </dl>
      </details>
    </header>
    <div className="api-contract-columns">
      <nav aria-label="API operations" className="api-operation-list">
        <label>Find operation
          <input type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
        </label>
        <ul>
          {visible.map((entry) => <li key={entry.operationId}>
            <button type="button" aria-pressed={operation?.operationId === entry.operationId}
              onClick={() => setSelected(entry.operationId)}>
              <span className="api-method" data-method={entry.method}>{entry.method}</span>
              <span><code>{entry.path}</code><small>{entry.operationId}</small></span>
            </button>
          </li>)}
        </ul>
        {!visible.length && <p className="node-editor-empty">{operations.length ? "No matching operations." : "The artifact declares no operations."}</p>}
      </nav>
      {operation && <ApiOperationContract key={operation.operationId} operation={operation} schemes={securitySchemes} />}
    </div>
    {Object.keys(schemas).length > 0 && <details className="api-definitions">
      <summary>Component schemas ({Object.keys(schemas).length})</summary>
      {Object.entries(schemas).map(([name, schema]) => <details key={name}>
        <summary>{name}</summary>
        <ApiJsonView value={schema} />
      </details>)}
    </details>}
  </>;
}

function ApiOperationContract({ operation, schemes }: { operation: ApiOperation; schemes: ApiArtifactDetail["securitySchemes"] }) {
  return <article className="api-operation" aria-label={operation.operationId}>
    <header>
      <div className="api-operation-title">
        <span className="api-method" data-method={operation.method}>{operation.method}</span>
        <h3><code>{operation.path}</code></h3>
      </div>
      <p>{operation.summary || operation.operationId}</p>
    </header>
    <section aria-label="Request">
      <h4>Request</h4>
      {!operation.parameters.length && !operation.requestBody && <p>No parameters or request body declared.</p>}
      {operation.parameters.map((parameter) => <details key={JSON.stringify([parameter.in, parameter.name])}>
        <summary><code>{String(parameter.name)}</code> · {String(parameter.in)}{parameter.required === true ? " · Required" : ""}</summary>
        <ApiJsonView value={parameter} />
      </details>)}
      {operation.requestBody && <details>
        <summary>Request body{operation.requestBody.required === true ? " · Required" : ""}</summary>
        <ApiJsonView value={operation.requestBody} />
      </details>}
    </section>
    <section aria-label="Responses">
      <h4>Responses</h4>
      {operation.responses.map(({ status, definition }) => <details key={status}>
        <summary><span className="api-response-status" data-success={status.startsWith("2")}>{status === "default" ? "Default" : status}</span>
          {typeof definition.description === "string" && <span> {definition.description}</span>}
        </summary>
        <ApiJsonView value={definition} />
      </details>)}
    </section>
    <section aria-label="Authentication">
      <h4>Authentication</h4>
      {operation.security.length ? <ol>
        {operation.security.map((requirement, index) => <li key={index}>
          {Object.keys(requirement).length === 0 ? "No credentials required for this alternative." :
            Object.entries(requirement).map(([name, scopes]) => <details key={name}>
              <summary>{name}{scopes.length ? " · " + scopes.join(", ") : ""}</summary>
              <ApiJsonView value={schemes[name]} />
            </details>)}
        </li>)}
      </ol> : <p>No authentication requirements declared.</p>}
    </section>
  </article>;
}

function ApiJsonView({ value }: { value: ApiJson }) {
  return <pre className="api-schema"><code>{JSON.stringify(value, null, 2)}</code></pre>;
}
