import { useEffect, useState } from "react";
import type { EnvironmentGraph } from "./graph-data";
import { formatTime } from "./graph-model";
import { promotionEndpoint } from "./promotion-data";
import type { PromotionHistory } from "./promotion-data";

export function GraphPromotionHistory({ graph, promotedRevision }: { graph: EnvironmentGraph; promotedRevision?: number }) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<PromotionHistory["history"]>();
  const [failure, setFailure] = useState(false);
  const endpoint = promotionEndpoint(graph);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setHistory(undefined);
    setFailure(false);
    void fetch(endpoint, { signal: controller.signal })
      .then((response): Promise<PromotionHistory> => {
        if (!response.ok) throw new Error("Could not load promotion history.");
        return response.json();
      })
      .then((result) => { if (!controller.signal.aborted) setHistory(result.history); })
      .catch(() => { if (!controller.signal.aborted) setFailure(true); });
    return () => controller.abort();
  }, [endpoint, open, promotedRevision]);

  return <details className="inspector-section" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Promotion history</summary>
    {failure ? <p className="empty-history" role="alert">Could not load promotion history.</p>
      : !history ? <p className="empty-history" role="status">Loading promotions…</p>
      : history.length === 0 ? <p className="empty-history">No promotions yet.</p>
      : <ol className="history">{history.map(({ revision, promotedAt }) => <li key={revision}>
        <div className="history-top"><strong>Revision {revision}</strong></div>
        <div className="history-bottom"><time dateTime={promotedAt}>{formatTime(promotedAt)}</time></div>
      </li>)}</ol>}
  </details>;
}
