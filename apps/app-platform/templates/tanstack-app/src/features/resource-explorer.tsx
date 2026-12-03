import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { createCollection, eq, useLiveQuery } from "@tanstack/react-db";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { QueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { createStore, useSelector } from "@tanstack/react-store";
import { useState } from "react";
import type { Resource } from "./resource";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

const resources = createCollection(queryCollectionOptions({
  queryClient,
  queryKey: ["sample-infrastructure"],
  staleTime: 60_000,
  async queryFn({ signal }): Promise<Resource[]> {
    const response = await fetch("/api/resources", { signal });
    if (!response.ok) throw new Error("Sample resources are temporarily unavailable.");
    return response.json();
  },
  getKey: (item) => item.id,
}));

type StatusFilter = "All" | Resource["status"];
const inspector = createStore<{ filter: StatusFilter; selectedId: string | null }>({ filter: "All", selectedId: null });

export function ResourceExplorer() {
  const filter = useSelector(inspector, (state) => state.filter);
  const selectedId = useSelector(inspector, (state) => state.selectedId);
  const { data, isLoading, isLoadingError } = useLiveQuery((query) => {
    const collection = query.from({ resource: resources });
    return filter === "All" ? collection : collection.where(({ resource }) => eq(resource.status, filter));
  });
  const selected = data?.find(({ id }) => id === selectedId);

  return (
    <div className="workspace">
      <section className="panel" aria-labelledby="resources-title">
        <div className="panel-heading">
          <h2 id="resources-title">Resources</h2>
          <label className="filter">Status
            <select value={filter} onChange={({ currentTarget }) => {
              const value = currentTarget.value as StatusFilter;
              inspector.setState(() => ({ filter: value, selectedId: null }));
            }}>
              <option>All</option>
              <option>Planned</option>
              <option>Ready</option>
            </select>
          </label>
        </div>
        {isLoadingError ? <p role="alert" className="empty">Could not load sample resources.</p>
          : isLoading ? <p role="status" className="empty">Loading sample resources…</p>
            : data?.length ? <ul className="resource-list">
              {data.map((resource) => <li key={resource.id}>
                <button type="button" aria-pressed={selectedId === resource.id} onClick={() => {
                  inspector.setState((state) => ({ ...state, selectedId: resource.id }));
                }}>
                  <span><small>{resource.kind}</small><strong>{resource.name}</strong></span>
                  <span className="status">{resource.status}</span>
                </button>
              </li>)}
            </ul> : <p className="empty">No resources match this status.</p>}
      </section>
      <section className="panel details" aria-labelledby="details-title">
        <div className="panel-heading"><h2 id="details-title">Details</h2></div>
        {selected ? <div className="detail-body">
          <h3>{selected.name}</h3>
          <p>{selected.description}</p>
          <ResourceAnswer key={selected.id} resource={selected} />
        </div> : <p className="empty">Select a resource to view its details.</p>}
        <div className="detail-footer"><Link to="/ide" className="button">Open CloudFormation IDE</Link></div>
      </section>
    </div>
  );
}

function ResourceAnswer({ resource }: { resource: Resource }) {
  const [threadId] = useState(() => crypto.randomUUID());
  const { messages, sendMessage, isLoading, error, stop } = useChat({
    threadId,
    connection: fetchServerSentEvents(`/api/ask?resource=${encodeURIComponent(resource.id)}`),
  });
  const answer = messages.findLast((message) => message.role === "assistant");

  return (
    <section className="answer" aria-label="Resource answer">
      <div className="answer-actions">
        <button type="button" disabled={isLoading} onClick={() => void sendMessage("What does this resource do?")}>
          Ask about this resource
        </button>
        {isLoading && <button type="button" onClick={stop}>Stop</button>}
      </div>
      {isLoading && <p role="status">Streaming simulated answer…</p>}
      {error && <p role="alert">Could not get a simulated answer. Try again.</p>}
      {answer && <div className="answer-copy" aria-label="Simulated answer">
        <strong>Simulated</strong>
        <p>{answer.parts.map((part) => part.type === "text" ? part.content : "").join("")}</p>
      </div>}
    </section>
  );
}
