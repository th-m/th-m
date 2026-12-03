import { useState } from "react";
import type { NodeEditorProps } from "../contract";
import { SampleWidget } from "./chart";
import { useLinkedMetrics } from "./linked-metrics";
import { maxWidgets, moveWidget, readWidgets } from "./settings";
import type { DashboardWidget } from "./settings";

type Props = Pick<NodeEditorProps, "edit" | "settings" | "changeSettings" | "node" | "scope" | "mode">;
type WidgetChange = Partial<Pick<DashboardWidget, "title" | "type" | "width" | "metric" | "metricNodeId" | "computeId">>;
type MetricChoice = { value: string; metric: string; nodeId: string; label: string };

function WidgetFields({ widget, computes, metrics, change }: {
  widget: DashboardWidget;
  computes: { id: string; name: string }[];
  metrics: MetricChoice[];
  change: (values: WidgetChange) => void;
}) {
  const missingCompute = widget.computeId && !computes.some(({ id }) => id === widget.computeId);
  const selectedMetric = widget.metricNodeId ? `${widget.metricNodeId}:${widget.metric}` : "";
  const missingMetric = !!selectedMetric && !metrics.some(({ value }) => value === selectedMetric);
  return <div className="observability-controls">
    <label>Title<input value={widget.title} maxLength={96} onChange={(event) => change({ title: event.target.value })} /></label>
    <label>Display<select value={widget.type} onChange={(event) => change({ type: event.target.value as DashboardWidget["type"] })}>
      <option value="chart">Time series</option><option value="table">Data table</option>
    </select></label>
    {(metrics.length > 0 || selectedMetric) && <label>Metric definition<select value={selectedMetric} onChange={(event) => {
      const choice = metrics.find(({ value }) => value === event.target.value);
      if (choice) change({ metricNodeId: choice.nodeId, metric: choice.metric });
      else change({ metricNodeId: "" });
    }}>
      <option value="">Manual metric name</option>
      {missingMetric && <option value={selectedMetric}>{widget.metric} · Definition unavailable</option>}
      {metrics.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select></label>}
    {!selectedMetric && <label>Metric name<input value={widget.metric} maxLength={96}
      onChange={(event) => change({ metric: event.target.value })} /></label>}
    <label>Compute<select value={widget.computeId} onChange={(event) => change({ computeId: event.target.value })}>
      <option value="">Unbound</option>
      {missingCompute && <option value={widget.computeId}>Missing connection</option>}
      {computes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <label>Width<select value={widget.width} onChange={(event) => change({ width: event.target.value === "2" ? 2 : 1 })}>
      <option value={1}>One column</option><option value={2}>Two columns</option>
    </select></label>
  </div>;
}

export function DashboardLayout({ edit, settings, changeSettings, node, scope, mode }: Props) {
  const [dragging, setDragging] = useState("");
  const [hover, setHover] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [source, setSource] = useState(mode === "live" ? "observed" : "sample");
  const widgets = readWidgets(settings);
  const connections = [...new Map([...node.inputs, ...node.outputs].map((row) => [row.id, row] as const)).values()];
  const computes = connections.filter(({ type }) => type === "Compute");
  const metricNodes = connections.filter(({ type }) => type === "Metrics");
  const definitions = useLinkedMetrics(metricNodes.map(({ id }) => id), scope, mode);
  const metricChoices = definitions.choices.map(({ nodeId, name }) => ({
    value: `${nodeId}:${name}`, metric: name, nodeId,
    label: `${metricNodes.find(({ id }) => id === nodeId)?.name ?? "Metrics"} · ${name}`,
  }));
  const tracerBound = connections.some(({ type }) => type === "Tracer");
  const save = (next: DashboardWidget[]) => changeSettings({ ...settings, widgets: next });

  function move(id: string, destination: number) {
    const next = moveWidget(widgets, id, destination);
    if (next === widgets) return;
    save(next);
    setAnnouncement(`${next[destination].title} moved to position ${destination + 1}.`);
  }

  function add() {
    const names = new Set(widgets.map(({ title }) => title));
    let position = widgets.length + 1;
    while (names.has(`Widget ${position}`)) position++;
    const next: DashboardWidget = {
      id: crypto.randomUUID(), title: `Widget ${position}`, type: "chart",
      width: 1, metric: "", computeId: "",
    };
    save([...widgets, next]);
    setAnnouncement(`Added ${next.title}.`);
  }

  const generated = ["Compute health", "Logs", ...(tracerBound ? ["Traces"] : [])];
  return <section className="observability-panel" aria-label="Dashboard design">
    <div className="observability-toolbar"><h3>Generated sections</h3></div>
    <div className="observability-generated">{generated.map((title) => <section key={title} className="observability-card">
      <h4>{title}</h4>
      <p className="observability-muted">{title === "Traces" ? "Tracer connected · No observations available"
        : computes.length ? `${computes.length} Compute ${computes.length === 1 ? "target" : "targets"} · No observations available`
        : "No Compute target connected"}</p>
    </section>)}</div>
    <div className="observability-toolbar"><h3>Explorer widgets</h3>
      {edit && <button type="button" className="draft-button" disabled={widgets.length >= maxWidgets} onClick={add}>Add widget</button>}
    </div>
    {!widgets.length && <p className="observability-muted">No explorer widgets are saved.</p>}
    {!!widgets.length && <div className="observability-controls"><label>Data source
      <select value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="sample">Sample</option><option value="observed">Observed</option>
      </select>
    </label></div>}
    {edit && definitions.pending && <p className="observability-muted" role="status">Loading linked metric definitions…</p>}
    {edit && !definitions.pending && !!definitions.missing &&
      <p className="observability-muted" role="status">Some linked metric definitions are unavailable.</p>}
    <p className="observability-sr" aria-live="polite">{announcement}</p>
    {widgets.length > 0 && <div className="observability-widgets">
      {widgets.map((widget, index) => {
        const title = widget.title || `Widget ${index + 1}`;
        const compute = computes.find(({ id }) => id === widget.computeId);
        const metricLabel = widget.metricNodeId ? metricChoices.find(({ value }) => value === `${widget.metricNodeId}:${widget.metric}`)?.label : "";
        function update(values: WidgetChange) {
          save(widgets.map((item) => item.id === widget.id ? { ...item, ...values } : item));
        }
        return <section key={widget.id} className="observability-card observability-widget" data-width={widget.width}
          aria-label={title} data-drop={hover === widget.id} onDragOver={edit ? (event) => {
            if (!dragging || dragging === widget.id) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setHover(widget.id);
          } : undefined} onDrop={edit ? (event) => {
            event.preventDefault();
            if (dragging) move(dragging, index);
            setDragging("");
            setHover("");
          } : undefined}>
          <div className="observability-toolbar"><h4>{title}</h4>
            {edit && <button type="button" className="draft-button observability-handle" draggable
              aria-label={`Move ${title}`}
              onDragStart={(event) => {
                setDragging(widget.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", widget.id);
              }} onDragEnd={() => { setDragging(""); setHover(""); }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                move(widget.id, index + (event.key === "ArrowUp" ? -1 : 1));
              }}>Move</button>}
          </div>
          {widget.computeId && <p className="observability-muted">{compute?.name ?? "Selected Compute connection is missing"}</p>}
          {widget.metric && <p className="observability-muted">{metricLabel || widget.metric}
            {widget.metricNodeId && !metricLabel && (definitions.pending ? " · Loading definition" : " · Definition unavailable")}
          </p>}
          {source === "sample" ? <SampleWidget metric={widget.metric} type={widget.type} />
            : <p className="observability-muted" role="status">{widget.metric ? "No observed points are available." : "Choose a metric to configure this widget."}</p>}
          {edit && <>
            <details><summary>Widget settings</summary><WidgetFields widget={widget} computes={computes} metrics={metricChoices} change={update} /></details>
            <div className="observability-actions">
              <button type="button" className="draft-button" disabled={index === 0} aria-label={`Move ${title} earlier`}
                onClick={() => move(widget.id, index - 1)}>Earlier</button>
              <button type="button" className="draft-button" disabled={index === widgets.length - 1} aria-label={`Move ${title} later`}
                onClick={() => move(widget.id, index + 1)}>Later</button>
              <button type="button" className="draft-button" aria-label={`Resize ${title}`}
                onClick={() => update({ width: widget.width === 1 ? 2 : 1 })}>{widget.width === 1 ? "Widen" : "Narrow"}</button>
              <button type="button" className="draft-button" aria-label={`Remove ${title}`}
                onClick={() => { save(widgets.filter((item) => item.id !== widget.id)); setAnnouncement(`Removed ${title}.`); }}>Remove</button>
            </div>
          </>}
        </section>;
      })}
    </div>}
  </section>;
}
