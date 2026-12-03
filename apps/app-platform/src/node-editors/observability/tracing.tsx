import { useState } from "react";
import type { NodeEditorProps } from "../contract";
import { SampleNotice } from "./chart";
import { sampleSpans } from "./examples";

type Props = Pick<NodeEditorProps, "edit" | "settings" | "changeSettings" | "mode">;
const spanEnd = Math.max(...sampleSpans.map((span) => span.start + span.duration));

function parentName(parent: string | null) {
  if (!parent) return "Root span";
  return sampleSpans.find(({ id }) => id === parent)?.name ?? "Missing parent span";
}

export function TraceWaterfall({ settings, mode }: Props) {
  const [source, setSource] = useState(mode === "live" ? "observed" : "sample");
  const [selected, setSelected] = useState<string>("root");
  const active = sampleSpans.find(({ id }) => id === selected) ?? sampleSpans[0];
  return <section className="observability-panel" aria-label="Trace waterfall">
    <div className="observability-controls"><label>Data source
      <select value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="sample">Sample</option><option value="observed">Observed</option>
      </select>
    </label></div>
    {settings.enabled === false && <p className="observability-muted">Tracing is disabled in this design.</p>}
    {source === "observed" ? <p className="observability-muted" role="status">No observed traces are available for this environment.</p>
      : <>
        <SampleNotice>Synthetic request trace · A parent span is missing</SampleNotice>
        <div className="observability-waterfall" aria-label="Sample spans by elapsed time">
          <div className="observability-waterfall-head"><strong>Operation</strong><span>0 ms <span>{spanEnd} ms</span></span></div>
          {sampleSpans.map((span) => <button key={span.id} type="button" aria-pressed={span.id === active.id}
            className="observability-span" onClick={() => setSelected(span.id)}>
            <span>{span.name}</span>
            <span className="observability-span-track">
              <span className="observability-span-bar" data-partial={span.status === "Partial"}
                style={{ insetInlineStart: `${span.start / spanEnd * 100}%`, width: `${span.duration / spanEnd * 100}%` }} />
              <span className="observability-sr">{span.start} milliseconds from start · {span.duration} milliseconds · {span.status}</span>
            </span>
          </button>)}
        </div>
        <section className="observability-card">
          <h3>{active.name}</h3>
          <dl className="observability-facts">
            <div><dt>Parent span</dt><dd>{parentName(active.parent)}</dd></div>
            <div><dt>Start</dt><dd>{active.start} ms</dd></div>
            <div><dt>Duration</dt><dd>{active.duration} ms</dd></div>
            <div><dt>Status</dt><dd>{active.status}</dd></div>
          </dl>
        </section>
        <details><summary>View span table</summary>
          <div className="observability-table-wrap"><table className="observability-table">
            <caption>Sample span records</caption>
            <thead><tr><th scope="col">Operation</th><th scope="col">Parent</th><th scope="col">Start</th>
              <th scope="col">Duration</th><th scope="col">Status</th></tr></thead>
            <tbody>{sampleSpans.map((span) => <tr key={span.id}>
              <th scope="row">{span.name}</th><td>{parentName(span.parent)}</td><td>{span.start} ms</td>
              <td>{span.duration} ms</td><td>{span.status}</td>
            </tr>)}</tbody>
          </table></div>
        </details>
      </>}
  </section>;
}

export function Instrumentation({ edit, settings, changeSettings }: Props) {
  const enabled = settings.enabled !== false;
  return <fieldset disabled={!edit} className="observability-panel">
    <legend>Instrumentation</legend>
    <label className="observability-checkbox"><input type="checkbox" checked={enabled}
      onChange={(event) => changeSettings({ enabled: event.target.checked })} /> Enable Lambda tracing</label>
    <p className="observability-muted">Saved instrumentation settings describe the design for this Tracer.</p>
  </fieldset>;
}
