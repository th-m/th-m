import { useEffect, useState } from "react";
import type { EnvironmentGraph, GraphResponse, GraphSelection } from "./graph-data";
import { hostedDemo, readHostedGraph } from "./hosted-demo";

const refreshInterval = 10_000;

export async function readGraph(selection: GraphSelection, signal: AbortSignal): Promise<GraphResponse> {
  if (hostedDemo) return readHostedGraph(selection);
  const query = new URLSearchParams();
  if (selection.tenant) query.set("tenant", selection.tenant);
  if (selection.project) query.set("project", selection.project);
  if (selection.environment) query.set("environment", selection.environment);
  const response = await fetch(`/api/graph?${query}`, { signal });
  if (!response.ok) {
    const body: { error?: string } = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "The graph could not load. Try again.");
  }
  return response.json();
}

type LiveRead = { source: EnvironmentGraph; graph: EnvironmentGraph; stale: boolean };

export function useLiveGraph(source: EnvironmentGraph | null | undefined, active: boolean) {
  const [read, setRead] = useState<LiveRead>();
  useEffect(() => {
    if (hostedDemo || !source || !active) return;
    const initial = source;
    const scope = { tenant: source.tenant, project: source.project.id, environment: source.environment.name };
    let disposed = false;
    let timer: number | undefined;
    let running: AbortController | undefined;

    async function update() {
      if (disposed || document.hidden || running) return;
      const controller = new AbortController();
      running = controller;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]);
      try {
        const { graph } = await readGraph(scope, signal);
        if (!graph || graph.environment.id !== initial.environment.id) throw new Error("Live graph scope changed.");
        if (!disposed && !signal.aborted && !document.hidden) {
          setRead((previous) => {
            const current = previous?.source === initial ? previous.graph : initial;
            const latest = JSON.stringify(current) === JSON.stringify(graph) ? current : graph;
            return previous?.source === initial && previous.graph === latest && !previous.stale
              ? previous : { source: initial, graph: latest, stale: false };
          });
        }
      } catch {
        if (!disposed && !controller.signal.aborted && !document.hidden) {
          setRead((previous) => previous?.source === initial
            ? previous.stale ? previous : { ...previous, stale: true }
            : { source: initial, graph: initial, stale: true });
        }
      } finally {
        running = undefined;
        if (!disposed && !document.hidden) {
          if (controller.signal.aborted) void update();
          else timer = window.setTimeout(update, refreshInterval);
        }
      }
    }

    function visibilityChanged() {
      window.clearTimeout(timer);
      if (document.hidden) running?.abort();
      else void update();
    }

    document.addEventListener("visibilitychange", visibilityChanged);
    void update();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      running?.abort();
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [active, source]);

  const current = read?.source === source ? read : undefined;
  return { graph: current?.graph ?? source, stale: current?.stale ?? false };
}
