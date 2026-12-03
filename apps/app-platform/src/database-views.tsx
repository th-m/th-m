import { ReactFlowProvider } from "@xyflow/react";
import { Database, PanelRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ErdCanvas } from "./erd-canvas";
import { erdRequest } from "./erd-client";
import type { DataLinkState, ErdDocument, SavedErd } from "./erd-data";
import { DirectedConnections } from "./node-inspection";
import type { NodeTarget } from "./node-inspection";
import { usePreviewStatus } from "./preview-controls";
import type { PreviewScope } from "./preview-controls";
import { displayName } from "./graph-model";

const empty: ErdDocument = { tables: [], foreignKeys: [] };
function useSaved(scope: PreviewScope) {
  const [saved, setSaved] = useState<SavedErd | null>();
  const [failure, setFailure] = useState(false);
  const endpoint = "/api/data-model?" + new URLSearchParams({ tenant: scope.tenant, app: scope.app });
  useEffect(() => {
    const controller = new AbortController();
    erdRequest<SavedErd | null>(endpoint, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setSaved(data);
    }).catch(() => { if (!controller.signal.aborted) setFailure(true); });
    return () => controller.abort();
  }, [endpoint]);
  return { saved, failure };
}

export function DatabaseLinkStatus({ scope, nodeId }: { scope: PreviewScope; nodeId: string }) {
  const { tenant, app, environment } = scope;
  const [link, setLink] = useState<DataLinkState["link"]>();
  useEffect(() => {
    if (!environment) return;
    const controller = new AbortController();
    erdRequest<DataLinkState>("/api/data-link?" + new URLSearchParams({ tenant, app, environment }), { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setLink(result.link); })
      .catch(() => { if (!controller.signal.aborted) setLink(undefined); });
    return () => controller.abort();
  }, [tenant, app, environment, nodeId]);
  const label = link?.id === nodeId ? link.missing ? "Saved link points to a missing node" : "Linked to the shared ERD"
    : link === undefined ? "Database link status unavailable" : "This Database node is unlinked";
  return <p className="empty-history">{label} · {displayName(environment ?? "")}</p>;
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

function ReadCanvas({ document }: { document: ErdDocument }) {
  const viewport = useRef<HTMLDivElement>(null);
  const icons = useMemo(() => new Map(document.tables.map((table) => [table.id, table.iconId ?? "table"])), [document]);
  return <ReactFlowProvider>
    <ErdCanvas readOnly document={document} icons={icons} viewport={viewport} onSelect={() => undefined}
      onPlace={() => undefined} fitRequest={0} />
  </ReactFlowProvider>;
}

export function DatabaseRead({ scope, node, onEdit, selectConnection }: {
  scope: PreviewScope; node?: NodeTarget; onEdit: () => void; selectConnection: (id: string) => void;
}) {
  const { saved, failure } = useSaved(scope);
  const { status, refresh } = usePreviewStatus(scope, true);
  const deployed = status?.state === "healthy";
  const document = deployed ? status.document ?? empty : status?.state === "drifted" ? empty : saved?.document ?? empty;
  return <section className="workspace graph-shell erd-workspace node-inspection-view" aria-label="Database Read">
    <div className="workspace-bar draft-toolbar">
      <Database size={17} aria-hidden="true" /><h2>Database Read</h2>
      <span className="draft-status">{deployed ? "Deployed schema" : status?.state === "drifted" ? "Observed schema" : "Shared ERD design"}</span>
      <button type="button" className="draft-button" onClick={refresh}>Refresh status</button>
      <button type="button" className="draft-button" onClick={onEdit}>Edit</button>
    </div>
    <div className="canvas">
      {status?.state === "drifted" ? <div className="inspector-content">
        <h3>Observed schema differs from the applied revision</h3>
        <ul>{status.tables?.map((table) => <li key={table.name}><b>{table.name}</b> · {table.columns.join(", ")}</li>)}</ul>
      </div> : <ReadCanvas key={status?.revision ?? saved?.revision ?? 0} document={document} />}
      {!deployed && !failure && saved === undefined && <p className="preview-read-status">Loading shared ERD…</p>}
      {!deployed && failure && <p className="preview-read-status">Shared ERD unavailable</p>}
    </div>
    <aside className="inspector" aria-label="Database status">
      <div className="workspace-bar"><PanelRight size={17} aria-hidden="true" /><h2>Details</h2></div>
      <div className="inspector-body"><div className="inspector-content">
        {node && <DatabaseLinkStatus scope={scope} nodeId={node.id} />}
        <dl className="facts">
          <div><dt>Environment</dt><dd>{displayName(scope.environment ?? "")}</dd></div>
          <div><dt>Health</dt><dd>{status?.state === "healthy" ? "Reachable, schema verified" : status?.state === "drifted"
            ? "Schema drift" : status?.state === "unreachable" ? "Unreachable" : "Unknown"}</dd></div>
          {status?.database && <div><dt>Database</dt><dd>{status.database}</dd></div>}
          {status?.observedAt && <div><dt>Observed</dt><dd>{new Date(status.observedAt).toLocaleString()}</dd></div>}
          {status?.revision && <div><dt>Applied ERD revision</dt><dd>{status.revision}</dd></div>}
          {saved && <div><dt>Saved design revision</dt><dd>{saved.revision}</dd></div>}
        </dl>
        {status?.state === "unbound" && <p className="empty-history">No deployment target is bound to this environment.</p>}
      </div>{node && <DirectedConnections node={node} select={selectConnection} />}</div>
    </aside>
  </section>;
}
