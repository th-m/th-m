import { useEffect, useState } from "react";
import { erdError, erdPut, erdRequest, ErdRequestError } from "./erd-client";
import type { DataLinkState } from "./erd-data";
import { displayName } from "./graph-model";

export type EditorActivity = { dirty: boolean; saving: boolean };
export const idleActivity: EditorActivity = { dirty: false, saving: false };

export function DataLinkPanel({ scope, environment, active, onActivity, nodeId }: {
  scope: { tenant: string; project: string };
  environment?: string;
  nodeId?: string;
  active: boolean;
  onActivity: (activity: EditorActivity) => void;
}) {
  const [state, setState] = useState<DataLinkState>();
  const [candidate, setCandidate] = useState<{ id: string; revision: number | null }>();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const endpoint = environment && `/api/data-link?${new URLSearchParams({ ...scope, environment })}`;
  const selected = candidate?.id ?? state?.link?.id ?? "";

  useEffect(() => { onActivity({ dirty: !!candidate, saving }); }, [onActivity, candidate, saving]);

  useEffect(() => {
    if (!endpoint || !active || saving) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setIssue(undefined);
    erdRequest<DataLinkState>(endpoint, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState(data);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setIssue(erdError(error));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [endpoint, active, attempt, saving]);

  function reload() {
    setCandidate(undefined);
    setConflict(false);
    setAttempt((value) => value + 1);
  }

  async function save(id: string | null, expectedRevision: number | null) {
    if (!endpoint || saving) return;
    setSaving(true);
    setIssue(undefined);
    try {
      setState(await erdRequest<DataLinkState>(endpoint, erdPut({ nodeId: id, expectedRevision })));
      setCandidate(undefined);
    } catch (error) {
      setIssue(erdError(error));
      setConflict(error instanceof ErdRequestError && [409, 422].includes(error.status));
    } finally {
      setSaving(false);
    }
  }

  const candidateMissing = !!candidate && !state?.choices.some(({ id }) => id === candidate.id);
  const changedOnServer = !!candidate && candidate.revision !== state?.revision;
  const canSave = !!candidate && !candidateMissing && !changedOnServer && !loading && !saving && !conflict;
  const extraOption = selected && !state?.choices.some(({ id }) => id === selected);

  return (
    <section className="inspector-section data-link" aria-label="Database link">
      <div className="section-heading"><h3>Database link</h3>{environment && <span>{displayName(environment)}</span>}</div>
      {!environment && <p className="empty-history">Select an environment to link a Database block.</p>}
      {endpoint && loading && !state && <p role="status" className="empty-history">Loading Database link…</p>}
      {issue && <p className="erd-error" role="alert">{issue}</p>}
      {state && <>
        {nodeId && <p className="empty-history">{state.link?.id === nodeId
          ? state.link.missing ? "This Database link is missing from the saved draft." : "This Database is linked to the shared project ERD."
          : "This Database is unlinked. You are editing the shared project ERD."}</p>}
        {state.link ? <p className={state.link.missing ? "erd-error" : "empty-history"}>
          {state.link.missing && <strong>Database block missing · </strong>}{state.link.label}
        </p> : <p className="empty-history">No Database block linked.</p>}
        {state.choices.length === 0 && <p className="empty-history">Add a Database block and save the Infrastructure draft to link it here.</p>}
        {(state.choices.length > 0 || extraOption) && <label className="draft-field">
          <span>Saved Database block</span>
          <select aria-label="Saved Database block" value={selected} disabled={loading || saving}
            onChange={(event) => {
              const id = event.target.value;
              setCandidate(id && id !== state.link?.id ? { id, revision: state.revision } : undefined);
              setConflict(false);
              setIssue(undefined);
            }}>
            <option value="">Choose a Database block</option>
            {extraOption && <option value={selected} disabled>{state.link?.id === selected ? state.link.label : "Selected block"} (missing)</option>}
            {state.choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>}
        {candidateMissing && <p className="erd-error" role="alert">The selected block is missing. Choose another block.</p>}
        {changedOnServer && <p className="erd-error" role="alert">The saved link changed. Reload it and review your choice.</p>}
        <div className="draft-actions data-link-actions">
          {(state.choices.length > 0 || !!candidate) && <button className="draft-button" type="button" disabled={!canSave}
            onClick={() => { if (candidate) void save(candidate.id, candidate.revision); }}>Save link</button>}
          {state.link && <button className="draft-button" type="button" disabled={loading || saving || conflict || changedOnServer}
            onClick={() => void save(null, state.revision)}>Clear link</button>}
        </div>
      </>}
      {(conflict || changedOnServer || (issue && !state)) &&
        <button className="draft-button data-link-reload" type="button" onClick={reload} disabled={saving || loading}>Reload link</button>}
    </section>
  );
}
