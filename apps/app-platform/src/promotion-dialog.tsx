import { useEffect, useRef } from "react";
import type { EnvironmentGraph } from "./graph-data";
import { displayName, tenantNames } from "./graph-model";

export function PromotionDialog({ graph, revision, promoting, onConfirm, onCancel }: {
  graph: EnvironmentGraph;
  revision: number;
  promoting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);

  function cancel() {
    if (promoting) return;
    dialog.current?.close();
    onCancel();
  }

  return (
    <dialog className="promotion-dialog" ref={dialog} aria-labelledby="promotion-title"
      aria-describedby="promotion-purpose" onCancel={(event) => { event.preventDefault(); cancel(); }}>
      <h2 id="promotion-title">Promote draft</h2>
      <p id="promotion-purpose">Set this saved revision as the environment’s intended configuration.</p>
      <dl className="facts">
        <div><dt>Tenant</dt><dd>{tenantNames[graph.tenant] ?? graph.tenant}</dd></div>
        <div><dt>Project</dt><dd>{graph.project.displayName}</dd></div>
        <div><dt>Environment</dt><dd>{displayName(graph.environment.name)}</dd></div>
        <div><dt>Saved revision</dt><dd>{revision}</dd></div>
      </dl>
      <p className="promotion-note">AWS deployment is a separate step.</p>
      <div className="promotion-actions">
        <button className="draft-button" type="button" onClick={cancel} disabled={promoting} autoFocus>Cancel</button>
        <button className="draft-button draft-primary" type="button" onClick={onConfirm} disabled={promoting}>
          {promoting ? "Promoting…" : "Confirm promotion"}
        </button>
      </div>
    </dialog>
  );
}
