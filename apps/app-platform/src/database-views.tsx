import { ReactFlowProvider } from "@xyflow/react";
import { Database, PanelRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ErdCanvas } from "./erd-canvas";
import { erdRequest } from "./erd-client";
import type { DataLinkState, ErdDocument, SavedErd } from "./erd-data";
import { DirectedConnections } from "./node-inspection";
import type { NodeTarget } from "./node-inspection";
import { usePreviewStatus } from "./preview-controls";
import type { PreviewScope } from "./preview-controls";
import { displayName } from "./graph-model";
import { GraphConnections, useGraphReveal } from "./graph-chrome";
import { tableConnections } from "./erd-connections";
import { automaticTableIcon, tableIconFallback } from "./table-icon-search";
import { useTablerIndex } from "./table-icon-picker";

const empty: ErdDocument = { tables: [], foreignKeys: [] };
function useSaved(scope: PreviewScope) {
  const [saved, setSaved] = useState<SavedErd | null>();
  const [failure, setFailure] = useState(false);
  const endpoint = "/api/data-model?" + new URLSearchParams({ tenant: scope.tenant, project: scope.project });
  useEffect(() => {
    const controller = new AbortController();
    erdRequest<SavedErd | null>(endpoint, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setSaved(data);
    }).catch(() => { if (!controller.signal.aborted) setFailure(true); });
    return () => controller.abort();
  }, [endpoint]);
  return { saved, failure };
}

function useDatabaseLink({ tenant, project, environment }: PreviewScope, nodeId: string | undefined, attempt: number) {
  const endpoint = environment && nodeId ? "/api/data-link?" + new URLSearchParams({ tenant, project, environment }) : undefined;
  const [loaded, setLoaded] = useState<{ endpoint: string; link?: DataLinkState["link"]; failed?: boolean }>();
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    erdRequest<DataLinkState>(endpoint, { signal: controller.signal }).then(({ link }) => {
      if (!controller.signal.aborted) setLoaded({ endpoint, link });
    }).catch(() => { if (!controller.signal.aborted) setLoaded({ endpoint, failed: true }); });
    return () => controller.abort();
  }, [endpoint, attempt]);
  return loaded?.endpoint === endpoint ? loaded : undefined;
}

export function ErdMiniature({ scope }: { scope: PreviewScope }) {
  const { saved, failure } = useSaved(scope);
  const tables = saved?.document.tables ?? [];
  const fields = new Map(tables.flatMap((table) => table.fields.map((field) => [field.id, table.name + "." + field.name])));
  return <div className="erd-miniature">
    <strong>Shared ERD</strong>
    {tables.slice(0, 3).map((table) => <article key={table.id}>
      <b>{table.name}</b><small>{table.fields.slice(0, 3).map(({ name }) => name).join(" · ")}</small>
    </article>)}
    {failure ? <p>ERD unavailable</p> : saved === undefined ? <p>Loading ERD…</p> :
      <small>{saved?.document.foreignKeys.length ?? 0} foreign keys</small>}
    {saved?.document.foreignKeys.slice(0, 2).map((edge) => <small key={edge.id}>
      {fields.get(edge.sourceField)} → {fields.get(edge.targetField)}
    </small>)}
  </div>;
}

type DatabaseReadProps = {
  scope: PreviewScope; node?: NodeTarget; onEdit: () => void; selectConnection: (id: string) => void;
};

export function DatabaseRead(props: DatabaseReadProps) {
  return <ReactFlowProvider><DatabaseReadPanel {...props} /></ReactFlowProvider>;
}

function DatabaseReadPanel({ scope, node, onEdit, selectConnection }: DatabaseReadProps) {
  const { saved, failure } = useSaved(scope);
  const { status, refresh } = usePreviewStatus(scope, true);
  const [linkAttempt, retryLink] = useState(0);
  const linked = useDatabaseLink(scope, node?.id, linkAttempt);
  const link = linked?.link;
  const linkedHere = !!node && link?.id === node.id;
  const inspectTarget = !node || (linkedHere && !link?.missing);
  const deployed = inspectTarget && status?.state === "healthy";
  const drifted = inspectTarget && status?.state === "drifted";
  const document = deployed ? status.document ?? empty : drifted ? empty : saved?.document ?? empty;
  const { viewport, reveal } = useGraphReveal();
  const [selectedId, setSelected] = useState<string>();
  const selected = document.tables.find(({ id }) => selectedId === id);
  const catalog = useTablerIndex();
  const icons = useMemo(() => new Map(document.tables.map((table) => [table.id, table.iconId ??
    (catalog.index ? automaticTableIcon(catalog.index, table.name) : tableIconFallback)])), [document, catalog.index]);
  const linkLabel = !linked ? "Loading Database link…"
    : linked.failed ? "Database link status unavailable"
    : linkedHere ? link?.missing ? "Saved link points to a missing node" : "Linked to the shared ERD"
    : "This Database node is unlinked";
  return <section className="workspace graph-shell erd-workspace node-inspection-view" aria-label="Database Read">
    <div className="workspace-bar draft-toolbar">
      <Database size={17} aria-hidden="true" /><h2>{node?.name ?? "Database"}</h2>
      <span className="draft-status">{deployed ? "Deployed schema" : drifted ? "Observed schema" : "Shared ERD design"}</span>
      <button type="button" className="draft-button" onClick={() => { refresh(); retryLink((attempt) => attempt + 1); }}>Refresh status</button>
      <button type="button" className="draft-button" onClick={onEdit}>Edit</button>
    </div>
    <div className="canvas">
      {drifted ? <div className="inspector-content">
        <h3>Observed schema differs from the applied revision</h3>
        <ul>{status.tables?.map((table) => <li key={table.name}><b>{table.name}</b> · {table.columns.join(", ")}</li>)}</ul>
      </div> : <ErdCanvas key={`${deployed ? "deployed" : "design"}:${deployed ? status.revision ?? 0 : saved?.revision ?? 0}`}
        readOnly document={document} icons={icons} viewport={viewport} selected={selected?.id} onSelect={setSelected}
        onPlace={() => undefined} fitRequest={0} />}
      {!deployed && !drifted && !failure && saved === undefined && <p className="preview-read-status">Loading shared ERD…</p>}
      {!deployed && !drifted && failure && <p className="preview-read-status">Shared ERD unavailable</p>}
    </div>
    <aside className="inspector" aria-label="Database status">
      <div className="workspace-bar"><PanelRight size={17} aria-hidden="true" /><h2>Details</h2></div>
      <div className="inspector-body">
        {selected && <section className="inspector-content" aria-label="Selected table">
          <h3>{selected.name}</h3>
          <dl className="facts">{selected.fields.map((field) => <div key={field.id}>
            <dt>{field.name}</dt><dd>{field.type}{field.key === "primary" ? " · Primary key" : field.key === "unique" ? " · Unique" : ""}</dd>
          </div>)}</dl>
          <GraphConnections rows={tableConnections(selected, document)} select={(id) => {
            setSelected(id);
            void reveal(id);
          }} />
        </section>}
        <div className="inspector-content">
          {node && <p className="empty-history">{linkLabel} · {displayName(scope.environment ?? "")}</p>}
          <dl className="facts">
            <div><dt>Environment</dt><dd>{displayName(scope.environment ?? "")}</dd></div>
            <div><dt>{inspectTarget ? "Health" : "Environment target health"}</dt><dd>{status?.state === "healthy" ? "Reachable, schema verified" : status?.state === "drifted"
              ? "Schema drift" : status?.state === "unreachable" ? "Unreachable" : "Unknown"}</dd></div>
            {inspectTarget && status?.database && <div><dt>Database</dt><dd>{status.database}</dd></div>}
            {inspectTarget && status?.observedAt && <div><dt>Observed</dt><dd>{new Date(status.observedAt).toLocaleString()}</dd></div>}
            {inspectTarget && status?.revision && <div><dt>Applied ERD revision</dt><dd>{status.revision}</dd></div>}
            {saved && <div><dt>Saved design revision</dt><dd>{saved.revision}</dd></div>}
          </dl>
          {status?.state === "unbound" && <p className="empty-history">No deployment target is bound to this environment.</p>}
        </div>
        {node && <DirectedConnections node={node} select={selectConnection} />}
      </div>
    </aside>
  </section>;
}
