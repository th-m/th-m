import { useEffect, useRef, useState } from "react";
import { erdError, erdRequest } from "./erd-client";
import type { PreviewOperation, PreviewReview, PreviewStatus } from "./preview-data";
import { displayName } from "./graph-model";

export type PreviewScope = { tenant: string; project: string; environment?: string };

function endpoint(scope: PreviewScope, action = "") {
  const { tenant, project, environment } = scope;
  return environment ? "/api/database-preview" + action + "?" + new URLSearchParams({ tenant, project, environment }) : undefined;
}
const post = (body: unknown): RequestInit => ({
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const inProgress = (op?: PreviewOperation) => op?.status === "queued" || op?.status === "running";

export function usePreviewStatus(scope: PreviewScope, active: boolean) {
  const url = endpoint(scope);
  const [attempt, retry] = useState(0);
  const [entry, setEntry] = useState<{ url: string; status: PreviewStatus }>();
  const status = entry?.url === url ? entry?.status : undefined;
  useEffect(() => {
    if (!url || !active) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    async function request() {
      const next = await erdRequest<PreviewStatus>(url!, { signal: controller.signal }).catch(() => ({ state: "unreachable" as const }));
      if (controller.signal.aborted) return;
      setEntry({ url: url!, status: next });
      pending = "operation" in next ? inProgress(next.operation) : pending;
      if (pending || next.state === "unreachable") timer = setTimeout(() => void request(), 2000);
    }
    void request();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [url, active, attempt]);
  return { status, refresh: () => retry((value) => value + 1) };
}

function ReviewDialog({ environment, review, confirming, onClose, onConfirm }: {
  environment: string;
  review: PreviewReview;
  confirming: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="promotion-dialog publish-review" aria-labelledby="preview-review-heading"
    onCancel={(event) => { event.preventDefault(); if (!confirming) onClose(); }}>
    <h2 id="preview-review-heading">Review {environment} Publish</h2>
    <dl><div><dt>Environment</dt><dd>{environment}</dd></div>
      <div><dt>Database</dt><dd>{review.database}</dd></div>
      <div><dt>Saved ERD revision</dt><dd>{review.revision}</dd></div></dl>
    {review.blocked.length > 0 ? <ul aria-label="Unsupported changes">{review.blocked.map((item, i) => <li key={i}>{item}</li>)}</ul>
      : review.changes.length === 0 ? <p>{environment} already matches this schema.</p>
      : <ol className="publish-changes">{review.changes.map(({ description, sql }) => <li key={sql}>
        {description}<code>{sql}</code>
      </li>)}</ol>}
    <div className="promotion-actions">
      <button type="button" className="draft-button" disabled={confirming} onClick={onClose}>Cancel</button>
      <button type="button" className="draft-button draft-primary" disabled={confirming || !!review.blocked.length || !review.changes.length}
        onClick={onConfirm}>{confirming ? "Confirming…" : "Confirm Publish"}</button>
    </div>
  </dialog>;
}

export function PublishControl({ scope, revision, blocked, active }: {
  scope: PreviewScope;
  revision: number | null;
  blocked: boolean;
  active: boolean;
}) {
  const { status, refresh } = usePreviewStatus(scope, active);
  const [selectedReview, setReview] = useState<PreviewReview>();
  const [busy, setBusy] = useState<"review" | "confirm">();
  const [issue, setIssue] = useState<string>();
  const reviewUrl = endpoint(scope, "/review");
  const confirmUrl = endpoint(scope, "/confirm");
  const environment = displayName(scope.environment ?? "");
  const pending = inProgress(status?.operation);
  const blockedMessage = status?.state === "unbound" ? "Publish requires a verified database binding for this environment."
    : status?.state === "drifted" ? `${environment} has schema drift. Review the target before publishing.`
    : status?.state === "unreachable" ? `${environment} database could not be reached.` : undefined;
  const review = selectedReview?.revision === revision && !blocked && active ? selectedReview : undefined;

  async function begin() {
    if (!reviewUrl || !revision || blocked || busy || status?.state !== "healthy") return;
    setBusy("review");
    setIssue(undefined);
    try { setReview(await erdRequest<PreviewReview>(reviewUrl, post({ revision }))); }
    catch (error) { setIssue(erdError(error)); }
    finally { setBusy(undefined); }
  }
  async function confirm() {
    if (!review || !confirmUrl || busy) return;
    setBusy("confirm");
    setIssue(undefined);
    try { await erdRequest<PreviewOperation>(confirmUrl, post({ revision: review.revision, reviewId: review.id })); setReview(undefined); }
    catch (error) { setIssue(erdError(error)); setReview(undefined); }
    finally { setBusy(undefined); refresh(); }
  }

  return <div className="preview-publish-control">
    <button type="button" className="draft-button draft-primary"
      disabled={blocked || !revision || status?.state !== "healthy" || !!busy || pending} onClick={() => void begin()}>
      {busy === "review" ? "Preparing review…" : "Publish"}
    </button>
    {review && <ReviewDialog environment={environment} review={review} confirming={busy === "confirm"} onClose={() => setReview(undefined)}
      onConfirm={() => void confirm()} />}
    {(issue || blockedMessage || status?.operation) && <span role={issue ? "alert" : "status"} className="publish-message">
      {issue ?? blockedMessage ?? (pending ? `${environment} publish in progress…` : status?.operation?.status === "succeeded"
        ? "Published ERD revision " + status.operation.revision : status?.operation?.issue)}
    </span>}
  </div>;
}
