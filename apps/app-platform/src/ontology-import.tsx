import { useEffect, useRef, useState } from "react";
import { erdError, erdRequest } from "./erd-client";
import { ontologyEndpoint } from "./ontology-data";
import type { OntologyScope, SavedOntology } from "./ontology-data";

export function OntologyImport({ scope, onImport, close }: {
  scope: OntologyScope;
  onImport: (model: SavedOntology) => string | undefined;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const endpoint = ontologyEndpoint(scope);
  const [model, setModel] = useState<SavedOntology>();
  const [issue, setIssue] = useState<string>();
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    erdRequest<SavedOntology>(endpoint, { signal: controller.signal }).then((saved) => {
      if (!controller.signal.aborted) setModel(saved);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setIssue(erdError(error));
    });
    return () => controller.abort();
  }, [endpoint]);

  return <dialog className="promotion-dialog ontology-import" ref={dialog} aria-labelledby="ontology-import-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <h2 id="ontology-import-title">Import project Ontology</h2>
    <p>Copy entities and relationships into this ERD as tables and foreign keys. Review the result before saving the ERD.</p>
    {model ? <p>{model.name} · revision {model.revision}</p> : !issue && <p role="status">Loading project Ontology…</p>}
    {issue && <p role="alert">{issue}</p>}
    <div className="promotion-actions">
      <button className="draft-button" type="button" onClick={close}>Cancel</button>
      <button className="draft-button draft-primary" type="button" disabled={!model} onClick={() => {
        if (!model) return;
        const issue = onImport(model);
        if (issue) setIssue(issue);
        else close();
      }}>Import Ontology</button>
    </div>
  </dialog>;
}
