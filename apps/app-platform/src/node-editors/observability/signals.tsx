import { useState } from "react";
import type { NodeEditorProps } from "../contract";
import { MetricTable, SampleNotice, TimeSeries } from "./chart";
import { filteredSampleLogs, sampleMetricTimes, sampleMetrics } from "./examples";
import {
  logContextFields, logLevels, maxDimensions, maxMetricDefinitions, metricUnits, readLogSettings, readMetrics,
} from "./settings";
import type { LogLevel, MetricDefinition, MetricUnit } from "./settings";

type Props = Pick<NodeEditorProps, "edit" | "settings" | "changeSettings" | "mode">;
type DefinitionChange = Partial<Pick<MetricDefinition, "name" | "unit" | "dimensions">>;

export function MetricsCharts({ settings, mode }: Props) {
  const [selected, setMetric] = useState("RequestCount");
  const [operation, setOperation] = useState("All operations");
  const [selectedUnit, setUnit] = useState<MetricUnit>();
  const [source, setSource] = useState(mode === "live" ? "observed" : "sample");
  const metrics = [...new Set([...Object.keys(sampleMetrics), ...readMetrics(settings).map(({ name }) => name).filter(Boolean)])];
  const metric = metrics.includes(selected) ? selected : metrics[0];
  const sample = Object.hasOwn(sampleMetrics, metric) ? sampleMetrics[metric] : undefined;
  const definition = readMetrics(settings).find(({ name }) => name === metric);
  const units: readonly MetricUnit[] = source === "sample" && sample?.unit === "Milliseconds"
    ? ["Milliseconds", "Seconds"]
    : [source === "sample" ? sample?.unit ?? definition?.unit ?? "None" : definition?.unit ?? "None"];
  const unit = selectedUnit && units.includes(selectedUnit) ? selectedUnit : units[0];
  const values = sample?.series[operation]?.map((value) => unit === "Seconds" ? value / 1_000 : value);
  return <section className="observability-panel" aria-label="Metric time series">
    <div className="observability-controls">
      <label>Data source<select value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="sample">Sample</option><option value="observed">Observed</option>
      </select></label>
      <label>Metric<select value={metric} onChange={(event) => { setMetric(event.target.value); setOperation("All operations"); setUnit(undefined); }}>
        {metrics.map((name) => <option key={name}>{name}</option>)}
      </select></label>
      <label>Operation dimension<select value={operation} disabled={!sample || source !== "sample"} onChange={(event) => setOperation(event.target.value)}>
        {Object.keys(sample?.series ?? { "All operations": [] }).map((entry) => <option key={entry}>{entry}</option>)}
      </select></label>
      <label>Unit<select value={unit} disabled={units.length < 2} onChange={(event) => setUnit(event.target.value as MetricUnit)}>
        {units.map((entry) => <option key={entry}>{entry}</option>)}
      </select></label>
    </div>
    {source === "observed" ? <p className="observability-muted" role="status">No observed metrics are available for this environment.</p>
      : values && sample ? <>
        <SampleNotice>Synthetic metric points</SampleNotice>
        <TimeSeries title={`${metric} · ${operation} · ${unit}`} values={values} />
        <details><summary>View sample data table</summary><MetricTable values={values} unit={unit} /></details>
      </> : <p className="observability-muted" role="status">No sample series matches this metric.</p>}
  </section>;
}

export function MetricDefinitions({ edit, settings, changeSettings }: Props) {
  const definitions = readMetrics(settings);
  const save = (next: MetricDefinition[]) => changeSettings({ ...settings, definitions: next });
  function update(index: number, change: DefinitionChange) {
    save(definitions.map((definition, at) => at === index ? { ...definition, ...change } : definition));
  }
  function add() {
    const used = new Set(definitions.map(({ name }) => name));
    let index = definitions.length + 1;
    while (used.has(`Metric${index}`)) index += 1;
    save([...definitions, { name: `Metric${index}`, unit: "Count", dimensions: [] }]);
  }
  return <section className="observability-panel" aria-label="Metric definitions">
    {!definitions.length && <p className="observability-muted">No metric definitions are saved.</p>}
    {definitions.map((definition, index) => <fieldset key={index} disabled={!edit} className="observability-card">
      <legend>{definition.name || `Metric ${index + 1}`}</legend>
      <div className="observability-controls">
        <label>Name<input value={definition.name} maxLength={96} onChange={(event) => update(index, { name: event.target.value })} /></label>
        <label>Unit<select value={definition.unit} onChange={(event) => update(index, { unit: event.target.value as MetricUnit })}>
          {metricUnits.map((unit) => <option key={unit}>{unit}</option>)}
        </select></label>
      </div>
      <div className="observability-controls">{definition.dimensions.map((name, dimension) => <label key={dimension}>Dimension {dimension + 1}
        <input value={name} maxLength={48} onChange={(event) => update(index, {
          dimensions: definition.dimensions.map((current, at) => at === dimension ? event.target.value : current),
        })} />
        {edit && <button type="button" className="draft-button" onClick={() => update(index, {
          dimensions: definition.dimensions.filter((_, at) => at !== dimension),
        })}>Remove dimension {dimension + 1}</button>}
      </label>)}</div>
      {edit && <div className="observability-actions">
        <button type="button" className="draft-button" disabled={definition.dimensions.length >= maxDimensions}
          onClick={() => update(index, { dimensions: [...definition.dimensions, ""] })}>Add dimension</button>
        <button type="button" className="draft-button" onClick={() => save(definitions.filter((_, at) => at !== index))}>Remove metric</button>
      </div>}
    </fieldset>)}
    {edit && <button type="button" className="draft-button" onClick={add} disabled={definitions.length >= maxMetricDefinitions}>Add metric</button>}
  </section>;
}

export function LoggerEvents({ settings, mode }: Props) {
  const [levelFilter, setFilter] = useState<LogLevel | "">("");
  const [query, setQuery] = useState("");
  const [selection, select] = useState("");
  const [source, setSource] = useState(mode === "live" ? "observed" : "sample");
  const { level, fields } = readLogSettings(settings);
  const records = filteredSampleLogs(level, fields, levelFilter, query);
  const active = records.find(({ id }) => id === selection) ?? records[0];
  const max = Math.max(1, ...sampleMetricTimes.map((time) => records.filter((entry) => entry.time === time).length));
  return <section className="observability-panel" aria-label="Log events">
    <div className="observability-controls">
      <label>Data source<select value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="sample">Sample</option><option value="observed">Observed</option>
      </select></label>
      <label>Event level<select value={levelFilter} disabled={source !== "sample"} onChange={(event) => setFilter(event.target.value as LogLevel | "")}>
        <option value="">All levels</option>{logLevels.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label>Search events<input type="search" value={query} disabled={source !== "sample"} onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    {source === "observed" ? <p className="observability-muted" role="status">No observed logs are available for this environment.</p>
      : <>
        <SampleNotice>Synthetic logs · Minimum level {level}</SampleNotice>
        <figure className="observability-log-figure" aria-label="Filtered log counts by time and level">
          <figcaption>Volume by level</figcaption>
          <div className="observability-volume">{sampleMetricTimes.map((time) => <div key={time} className="observability-volume-column">
            <div className="observability-volume-bars" aria-label={time}>
              {logLevels.map((item) => {
                const count = records.filter((entry) => entry.time === time && entry.level === item).length;
                return <span key={item} data-level={item} style={{ height: `${count / max * 100}%` }}>
                  <span className="observability-sr">{item} {count}</span>
                </span>;
              })}
            </div><small>{time}</small>
          </div>)}</div>
          <ul className="observability-legend">{logLevels.map((item) => <li key={item} data-level={item}>{item}</li>)}</ul>
        </figure>
        {!records.length ? <p className="observability-muted" role="status">No sample events match these filters.</p> :
          <div className="observability-split">
            <div className="observability-table-wrap"><table className="observability-table">
              <caption>Filtered sample events</caption>
              <thead><tr><th scope="col">Time</th><th scope="col">Level</th><th scope="col">Event</th></tr></thead>
              <tbody>{records.map((entry) => <tr key={entry.id}>
                <td>{entry.time}</td><td><span data-level={entry.level} className="observability-level">{entry.level}</span></td>
                <td><button type="button" className="observability-text-button" aria-pressed={entry.id === active?.id}
                  onClick={() => select(entry.id)}>{entry.message}</button></td>
              </tr>)}</tbody>
            </table></div>
            {active && <section className="observability-card"><h3>Structured record</h3>
              <pre>{JSON.stringify({ time: active.time, level: active.level, message: active.message, ...active.context }, null, 2)}</pre>
            </section>}
          </div>}
      </>}
  </section>;
}

export function LoggerSettings({ edit, settings, changeSettings }: Props) {
  const { level, fields } = readLogSettings(settings);
  return <fieldset className="observability-panel" disabled={!edit}>
    <legend>Logging design</legend>
    <div className="observability-controls"><label>Minimum level
      <select value={level} onChange={(event) => changeSettings({ ...settings, level: event.target.value })}>
        {logLevels.map((item) => <option key={item}>{item}</option>)}
      </select>
    </label></div>
    <fieldset className="observability-card"><legend>Context fields</legend>
      {logContextFields.map((field) => <label className="observability-checkbox" key={field}>
        <input type="checkbox" checked={fields.includes(field)} onChange={(event) => changeSettings({ ...settings,
          contextFields: event.target.checked ? [...fields, field] : fields.filter((entry) => entry !== field),
        })} /> {field}
      </label>)}
    </fieldset>
  </fieldset>;
}
