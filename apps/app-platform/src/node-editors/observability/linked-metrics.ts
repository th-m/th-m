import { useEffect, useState } from "react";
import type { EditorMode } from "../contract";
import { readNodeEditor } from "../editor-data";
import type { EditorScope } from "../editor-data";
import { readMetrics } from "./settings";

export type LinkedMetric = { nodeId: string; name: string };
type MetricRead = { key: string; choices: LinkedMetric[]; missing: number };
const requestBatchSize = 4;

export function useLinkedMetrics(nodeIds: string[], scope: EditorScope | undefined, mode: EditorMode | undefined) {
  const ids = [...new Set(nodeIds)].sort().join(",");
  const tenant = scope?.tenant;
  const project = scope?.project;
  const environment = scope?.environment;
  const key = JSON.stringify([ids, tenant, project, environment, mode]);
  const [read, setRead] = useState<MetricRead>();
  const active = !!(ids && tenant && project && environment && mode);

  useEffect(() => {
    if (!ids || !tenant || !project || !environment || !mode) return;
    const controller = new AbortController();
    const { signal } = controller;
    const selection = { tenant, project, environment };
    const readMode = mode;
    const linked = ids.split(",");
    const choices: LinkedMetric[] = [];
    let missing = 0;

    async function load() {
      for (let offset = 0; offset < linked.length && !signal.aborted; offset += requestBatchSize) {
        const batch = linked.slice(offset, offset + requestBatchSize);
        const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(8_000)]);
        const results = await Promise.allSettled(batch.map((id) => readNodeEditor(selection, id, readMode, requestSignal)));
        for (const [index, result] of results.entries()) {
          if (result.status === "rejected") { missing++; continue; }
          const settings = result.value.settings?.settings;
          for (const { name } of settings ? readMetrics(settings) : []) {
            choices.push({ nodeId: batch[index], name });
          }
        }
      }
      if (!signal.aborted) setRead({ key, choices, missing });
    }

    void load();
    return () => controller.abort();
  }, [project, environment, ids, key, mode, tenant]);

  const result = read?.key === key ? read : undefined;
  return { choices: result?.choices ?? [], missing: result?.missing ?? 0, pending: active && !result };
}
