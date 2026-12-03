import { useEffect, useRef, useState } from "react";
import { erdError, erdRequest } from "./erd-client";
import { ontologyEndpoint } from "./ontology-data";
import type { OntologyScope, OntologySummary, SavedOntology } from "./ontology-data";

export function OntologyImport({ scope, onImport, close }: {
  scope: OntologyScope;
  onImport: (model: SavedOntology) => string | undefined;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const endpoint = ontologyEndpoint(scope);
  const [models, setModels] = useState<OntologySummary[]>();
  const [id, choose] = useState("");
  const [attempting, setAttempting] = useState(false);
  const [issue, setIssue] = useState<string>();
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    erdRequest<OntologySummary[]>(endpoint, { signal: controller.signal }).then((items) => {
      if (!controller.signal.aborted) setModels(items);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setIssue(erdError(error));
    });
    return () => controller.abort();
  }, [endpoint]);
  async function importModel() {
    if (!id || attempting) return;
    setAttempting(true);
    setIssue(undefined);
    try {
      const model = await erdRequest<SavedOntology>(ontologyEndpoint(scope, id));
      const issue = onImport(model);
      if (issue) setIssue(issue);
      else close();
    } catch (error) {
      setIssue(erdError(error));
    } finally { setAttempting(false); }
  }
  return <dialog className="promotion-dialog ontology-import" ref={dialog} aria-labelledby="ontology-import-title"
    onCancel={(event) => { event.preventDefault(); if (!attempting) close(); }}>
    <h2 id="ontology-import-title">Import ontology model</h2>
    <p>Copy entities and relationships into this ERD as tables and foreign keys. Review the result before saving the ERD.</p>
    {models?.length ? <label className="draft-field">Saved model
      <select aria-label="Saved model" value={id} onChange={(event) => choose(event.target.value)} disabled={attempting}>
        <option value="">Select a model</option>
        {models.map(({ id, name, revision }) => <option key={id} value={id}>{name} · revision {revision}</option>)}
      </select>
    </label> : !issue && <p role="status">{models ? "Save a model in Ontology to import it here." : "Loading saved models…"}</p>}
    {issue && <p role="alert">{issue}</p>}
    <div className="promotion-actions">
      <button className="draft-button" type="button" disabled={attempting} onClick={close}>Cancel</button>
      <button className="draft-button draft-primary" type="button" disabled={!id || attempting} onClick={() => void importModel()}>
        {attempting ? "Importing…" : "Import model"}
      </button>
    </div>
  </dialog>;
}
