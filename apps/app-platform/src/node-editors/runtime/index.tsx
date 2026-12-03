import { useId, useMemo, useState } from "react";
import type { NodeSettings } from "../../node-editor-data";
import type { EditorKind, NodeEditorProps } from "../contract";
import { EditorTabs, RelationDiagram } from "../ui";
import { nextScheduledRuns } from "./schedule";
import { bindingSetting, booleanSetting, numberSetting, parseHostRoutes, qualifiedSymbol, stringSetting } from "./settings";
import { TemplateEditor } from "./template-editor";
import type { HandlerTraceReport } from "./trace-data";
import "./runtime.css";

export { validateRuntime } from "./settings";

function TextField({ label, value, change, hint, lines }: {
  label: string; value: string; change: (next: string) => void; hint?: string; lines?: number;
}) {
  const id = useId();
  return <label className="runtime-field">
    <span>{label}</span>
    {lines ? <textarea rows={lines} value={value} onChange={event => change(event.target.value)}
      aria-describedby={hint ? id : undefined} /> : <input value={value} onChange={event => change(event.target.value)}
      aria-describedby={hint ? id : undefined} />}
    {hint && <small id={id}>{hint}</small>}
  </label>;
}

function SelectField({ label, value, change, options }: {
  label: string; value: string; change: (value: string) => void; options: { value: string; label: string }[];
}) {
  return <label className="runtime-field"><span>{label}</span>
    <select value={value} onChange={event => change(event.target.value)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

function NumberField({ label, value, min, max, change }: {
  label: string; value: number; min: number; max: number; change: (value: number) => void;
}) {
  return <label className="runtime-field"><span>{label}</span>
    <input type="number" min={min} max={max} value={value}
      onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) change(event.target.valueAsNumber); }} />
  </label>;
}

function CheckField({ label, checked, change }: { label: string; checked: boolean; change: (checked: boolean) => void }) {
  return <label className="runtime-check">
    <input type="checkbox" checked={checked} onChange={event => change(event.target.checked)} />{label}
  </label>;
}

function connectionOptions(node: NodeEditorProps["node"]) {
  return [...new Map([...node.inputs, ...node.outputs].map(item =>
    [item.id, { value: item.id, label: `${item.name} · ${item.type}` }])).values()];
}

function SourceBindings({ node, value, change }: {
  node: NodeEditorProps["node"]; value: Record<string, string>; change: (next: Record<string, string>) => void;
}) {
  const [symbol, setSymbol] = useState("");
  const options = connectionOptions(node);
  const [target, selectTarget] = useState("");
  const picked = options.some(option => option.value === target);
  const name = symbol.trim();
  return <div className="runtime-bindings">
    <h3>Data source references</h3>
    {Object.keys(value).length > 0 && <ul>{Object.entries(value).map(([binding, nodeId]) => <li key={binding}>
      <code>{binding}</code><span>{options.find(item => item.value === nodeId)?.label ?? "Connection unavailable"}</span>
      <button type="button" className="draft-button" aria-label={`Remove ${binding} reference`} onClick={() => {
        const next = { ...value };
        delete next[binding];
        change(next);
      }}>Remove</button>
    </li>)}</ul>}
    {!options.length ? <p className="node-editor-empty">Connect a data source in the Infrastructure graph to bind it here.</p> : <>
      <div className="runtime-form-grid">
        <TextField label="TypeScript source symbol" value={symbol} change={setSymbol} hint="For example, documents or stores.documents." />
        <SelectField label="Connected data source" value={picked ? target : ""} change={selectTarget}
          options={[{ value: "", label: "Choose a connected node" }, ...options]} />
      </div>
      <button type="button" className="draft-button" disabled={!picked || !qualifiedSymbol.test(name) || Object.hasOwn(value, name)}
        onClick={() => { change({ ...value, [name]: target }); setSymbol(""); selectTarget(""); }}>Add data source reference</button>
    </>}
  </div>;
}

function RuntimeForms({ props }: { props: NodeEditorProps }) {
  const { kind, settings, changeSettings, node } = props;
  const str = (key: string, fallback?: string) => stringSetting(settings, key, fallback);
  const num = (key: string, fallback: number) => numberSetting(settings, key, fallback);
  const flag = (key: string, fallback?: boolean) => booleanSetting(settings, key, fallback);
  const set = (key: string) => (value: NodeSettings[string]) => changeSettings({ ...settings, [key]: value });
  const handler = <TextField label="Handler path" value={str("handlerPath")} change={set("handlerPath")}
    hint="TypeScript file relative to this Nx project." />;

  if (!props.edit) return <RuntimeSettingsSummary kind={kind} settings={settings} node={node} />;
  switch (kind) {
    case "Compute":
      return <div className="runtime-form">
        <div className="runtime-form-grid">
          <SelectField label="Runtime" value={str("runtime", "serverless")} change={set("runtime")}
            options={[{ value: "serverless", label: "Serverless" }, { value: "container", label: "Container" }]} />
          {handler}
          <TextField label="Handler export" value={str("handlerExport", "handler")} change={set("handlerExport")}
            hint="Enter an identifier or default." />
        </div>
        <SourceBindings node={node} value={bindingSetting(settings)} change={set("sourceBindings")} />
      </div>;
    case "Realtime":
      return <div className="runtime-form-grid">
        <TextField label="Namespace" value={str("namespace")} change={set("namespace")} />
        <TextField label="Channel name" value={str("channel")} change={set("channel")} />
        <TextField label="Message schema" value={str("messageSchema")} change={set("messageSchema")} lines={5}
          hint="Enter a JSON object describing the message." />
        <TextField label="Sample message" value={str("messageExample")} change={set("messageExample")} lines={5} />
        <p className="runtime-caption">Realtime uses the app’s default compute.</p>
      </div>;
    case "AsyncJob":
      return <div className="runtime-form-grid">
        {handler}
        <TextField label="Sample payload" value={str("payload")} change={set("payload")} lines={4} hint="JSON payload for reference." />
        <NumberField label="Delivery attempts" value={num("deliveryAttempts", 3)} min={1} max={1000} change={set("deliveryAttempts")} />
        <NumberField label="Batch size" value={num("batchSize", 10)} min={1} max={10000} change={set("batchSize")} />
        <NumberField label="Batching window (seconds)" value={num("batchWindow", 5)} min={0} max={300} change={set("batchWindow")} />
        <CheckField label="Track job status" checked={flag("trackStatus")} change={set("trackStatus")} />
      </div>;
    case "CronJob":
      return <div className="runtime-form-grid">
        <TextField label="Schedule expression" value={str("schedule")} change={set("schedule")}
          hint="For example rate(15 minutes) or cron(0 9 ? * MON-FRI *)." />
        <TextField label="Time zone" value={str("timeZone", "UTC")} change={set("timeZone")}
          hint="Use an IANA name such as America/Los_Angeles." />
        {handler}
        <TextField label="Sample input" value={str("payload")} change={set("payload")} lines={4} />
        <CheckField label="Enable schedule" checked={flag("enabled", true)} change={set("enabled")} />
      </div>;
    case "Hosting": {
      const backend = str("backendNodeId");
      const options = connectionOptions(node);
      if (backend && !options.some(item => item.value === backend)) options.push({ value: backend, label: "Connection unavailable" });
      return <div className="runtime-form-grid">
        <TextField label="Framework" value={str("framework")} change={set("framework")} />
        <TextField label="Source directory" value={str("sourceDirectory")} change={set("sourceDirectory")}
          hint="Choose a directory relative to the Nx project." />
        <TextField label="Build command" value={str("buildCommand")} change={set("buildCommand")} />
        <SelectField label="Backend" value={backend} change={set("backendNodeId")}
          options={[{ value: "", label: "No backend" }, ...options]} />
        <TextField label="Route declarations" value={str("routeDeclarations")} change={set("routeDeclarations")} lines={5}
          hint="One per line, such as / -> static, /docs -> server-rendered or /api -> backend." />
      </div>;
    }
    default:
      return null;
  }
}

function RuntimeSettingsSummary({ kind, settings, node }: {
  kind: EditorKind; settings: NodeSettings; node: NodeEditorProps["node"];
}) {
  const text = (key: string, fallback?: string) => stringSetting(settings, key, fallback);
  const number = (key: string, fallback: number) => numberSetting(settings, key, fallback);
  const status = (key: string, fallback?: boolean) => booleanSetting(settings, key, fallback) ? "Enabled" : "Disabled";
  const data: Partial<Record<EditorKind, [string, string | number][]>> = {
    Compute: [["Runtime", text("runtime", "Serverless")], ["Handler path", text("handlerPath")],
      ["Handler export", text("handlerExport", "handler")], ["Source bindings", Object.keys(bindingSetting(settings)).length]],
    Realtime: [["Namespace", text("namespace")], ["Channel", text("channel")], ["Compute", "App default"]],
    AsyncJob: [["Handler", text("handlerPath")], ["Delivery attempts", number("deliveryAttempts", 3)], ["Batch size", number("batchSize", 10)],
      ["Batching window", `${number("batchWindow", 5)}s`], ["Status tracking", status("trackStatus")]],
    CronJob: [["Schedule", text("schedule")], ["Time zone", text("timeZone", "UTC")], ["Handler", text("handlerPath")],
      ["Enabled", status("enabled", true)]],
    Hosting: [["Framework", text("framework")], ["Source directory", text("sourceDirectory")], ["Build command", text("buildCommand")],
      ["Backend", connectionOptions(node).find(item => item.value === text("backendNodeId"))?.label ?? ""]],
  };
  const facts = data[kind];
  if (!facts || !Object.keys(settings).some(key => key !== "stackNodeId")) {
    return <p className="node-editor-empty">No settings are recorded for this node.</p>;
  }
  return <dl className="runtime-facts">
    {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === "" ? "Unavailable" : value}</dd></div>)}
  </dl>;
}

const stepKind = {
  served: "Served output", operation: "Operation", branch: "Branch", source: "Source reference", unresolved: "Unresolved",
};

function ComputeFlow({ trace }: { trace?: HandlerTraceReport }) {
  const [selected, setSelected] = useState<string>();
  const step = trace?.steps.find(item => item.id === selected);
  if (!trace) return <p className="node-editor-empty">The handler trace is not available yet.</p>;
  const provenance = { workspace: "Local Nx workspace", deployed: "Deployed revision", sample: "Sample", unavailable: "Unavailable" };
  const lines = trace.sourceText?.split(/\r?\n/) ?? [];
  const from = Math.max(0, (step?.location.line ?? 1) - 4);
  const binding = step?.binding;
  return <div className="runtime-compute-flow">
    <p className="runtime-caption">
      <strong>{provenance[trace.source]}</strong>{trace.path && <> · <code>{trace.path}</code></>}{trace.revision && <> · <code>{trace.revision}</code></>}
    </p>
    {trace.message && <p role="status" className="runtime-caption">{trace.message}</p>}
    {trace.steps.length > 0 && <RelationDiagram label="Handler data flow"
      nodes={trace.steps.map(item => ({ id: item.id, label: item.label, detail: stepKind[item.kind] }))}
      edges={trace.links} selected={selected} onSelect={setSelected} />}
    {step && <section className="runtime-trace-source" aria-label="Handler source location">
      <header><h3>{step.label}</h3><code>{trace.path}:{step.location.line}:{step.location.column}</code></header>
      {binding && <p className="runtime-caption">Binding · {binding}</p>}
      {lines.length > 0 && <pre tabIndex={0}>{lines.slice(from, from + 7).map((text, index) => {
        const line = from + index + 1;
        return <span key={line} className={line === step.location.line ? "runtime-current-line" : undefined}>
          <span className="runtime-line-number" aria-hidden="true">{line}</span>{text}{"\n"}
        </span>;
      })}</pre>}
    </section>}
  </div>;
}

function StructuredPreview({ title, value }: { title: string; value: string }) {
  if (!value) return null;
  let formatted: string;
  try { formatted = JSON.stringify(JSON.parse(value), null, 2); }
  catch { return <p className="runtime-caption">{title} contains invalid JSON.</p>; }
  return <details className="runtime-definitions">
    <summary>{title}</summary><pre className="runtime-json" tabIndex={0}>{formatted}</pre>
  </details>;
}

function RealtimeFlow({ settings, node, edit }: Pick<NodeEditorProps, "settings" | "node" | "edit">) {
  const channel = stringSetting(settings, "channel");
  const namespace = stringSetting(settings, "namespace");
  const inputs = node.inputs.map(item => ({ id: `publisher:${item.key}`, label: item.name, detail: item.type }));
  const outputs = node.outputs.map(item => ({ id: `subscriber:${item.key}`, label: item.name, detail: item.type }));
  const show = Boolean(channel || namespace || inputs.length || outputs.length || edit);
  return <>
    {show ? <RelationDiagram label="Realtime channel flow" nodes={[
      ...inputs, { id: "channel", label: channel || "Channel", detail: namespace || "Namespace unavailable" }, ...outputs,
    ]} edges={[
      ...inputs.map(item => ({ from: item.id, to: "channel", label: "Publishes" })),
      ...outputs.map(item => ({ from: "channel", to: item.id, label: "Subscribes" })),
    ]} /> : <p className="node-editor-empty">No channel or publisher and subscriber bindings are recorded.</p>}
    <p className="runtime-caption">Realtime uses the app’s default compute.</p>
    <StructuredPreview title="Message schema" value={stringSetting(settings, "messageSchema")} />
    <StructuredPreview title="Sample message" value={stringSetting(settings, "messageExample")} />
  </>;
}

function AsyncJobFlow({ settings, node, edit }: Pick<NodeEditorProps, "settings" | "node" | "edit">) {
  const handler = stringSetting(settings, "handlerPath");
  const configured = edit || Boolean(handler) || Object.hasOwn(settings, "deliveryAttempts");
  if (!configured) return <p className="node-editor-empty">No job or worker configuration is recorded.</p>;
  const attempts = numberSetting(settings, "deliveryAttempts", 3);
  const nodes = [
    { id: "enqueue", label: "Enqueue", detail: node.inputs[0]?.name },
    { id: "queue", label: "Job queue" },
    { id: "worker", label: "Worker", detail: handler || "Handler unavailable" },
    { id: "dead-letter", label: "Dead-letter queue", detail: `After ${attempts} delivery ${attempts === 1 ? "attempt" : "attempts"}` },
  ];
  const edges = [{ from: "enqueue", to: "queue", label: "Submit" }, { from: "queue", to: "worker", label: "Process" },
    { from: "worker", to: "dead-letter", label: "Final attempt failed" }];
  if (attempts > 1) edges.push({ from: "worker", to: "queue", label: "Retry" });
  return <>
    <RelationDiagram label="Async job delivery and recovery" nodes={nodes} edges={edges} />
    {booleanSetting(settings, "trackStatus") && <p className="runtime-caption">Status tracking enabled</p>}
    <StructuredPreview title="Sample payload" value={stringSetting(settings, "payload")} />
  </>;
}

function CronTimeline({ settings }: { settings: NodeSettings }) {
  const raw = stringSetting(settings, "schedule");
  const zone = stringSetting(settings, "timeZone", "UTC") || "UTC";
  const enabled = booleanSetting(settings, "enabled", true);
  const [from] = useState(() => Date.now());
  const preview = useMemo(() => raw && enabled ? nextScheduledRuns(raw, zone, from) : null, [raw, zone, enabled, from]);
  if (!raw) return <p className="node-editor-empty">No schedule is recorded.</p>;
  if (!enabled) return <p className="node-editor-empty">This schedule is disabled.</p>;
  if (preview?.error) return <p role="status" className="node-editor-empty">{preview.error}</p>;
  const label = new Intl.DateTimeFormat(undefined, { timeZone: zone, dateStyle: "medium", timeStyle: "short" });
  const handler = stringSetting(settings, "handlerPath");
  return <div className="runtime-schedule">
    <p className="runtime-caption"><strong>{raw}</strong> · {zone}{/^rate\(/i.test(raw) && " · Estimated from now"}</p>
    {preview?.runs.length ? <ol aria-label="Next scheduled runs">{preview.runs.map((time) =>
      <li key={time}><time dateTime={new Date(time).toISOString()}>{label.format(time)}</time></li>)}</ol>
      : <p className="node-editor-empty">No matching run in the next 40 days.</p>}
    {handler && <RelationDiagram label="Schedule and configured handler"
      nodes={[{ id: "schedule", label: "Schedule", detail: raw }, { id: "handler", label: "Handler", detail: handler }]}
      edges={[{ from: "schedule", to: "handler", label: "Invokes" }]} />}
    <StructuredPreview title="Sample input" value={stringSetting(settings, "payload")} />
  </div>;
}

type RouteBranch = { path: string; destination?: string; children: Map<string, RouteBranch> };

function RouteTree({ branch, backend }: { branch: RouteBranch; backend?: string }) {
  const children = Array.from(branch.children.values()).sort((a, b) => a.path.localeCompare(b.path));
  const label = <><code>{branch.path}</code>{branch.destination && <small>{branch.destination}
    {branch.destination === "backend" && <> · {backend || "Binding unavailable"}</>}</small>}</>;
  return <li>{children.length > 0 ? <details open><summary>{label}</summary>
    <ul>{children.map(item => <RouteTree key={item.path} branch={item} backend={backend} />)}</ul>
  </details> : <div>{label}</div>}</li>;
}

function HostingRoutes({ settings, node }: Pick<NodeEditorProps, "settings" | "node">) {
  const draftRoutes = stringSetting(settings, "routeDeclarations");
  const backendId = stringSetting(settings, "backendNodeId");
  const backend = connectionOptions(node).find(item => item.value === backendId)?.label;
  if (!draftRoutes) return <p className="node-editor-empty">No hosting route declarations are recorded.</p>;
  const tree: RouteBranch = { path: "/", children: new Map() };
  try {
    for (const route of parseHostRoutes(draftRoutes)) {
      let branch = tree;
      for (const segment of route.path.split("/").filter(Boolean)) {
        let child = branch.children.get(segment);
        if (!child) {
          child = { path: `${branch.path === "/" ? "" : branch.path}/${segment}`, children: new Map() };
          branch.children.set(segment, child);
        }
        branch = child;
      }
      branch.destination = route.destination;
    }
  } catch {
    return <p className="node-editor-empty">The route declarations could not be read. Review Settings.</p>;
  }
  return <ul className="runtime-route-tree" aria-label="Hosting route tree">
    <RouteTree branch={tree} backend={backend} />
  </ul>;
}

const runtimeTabs: Partial<Record<EditorKind, readonly string[]>> = {
  Compute: ["Data flow", "Template", "Settings"],
  Realtime: ["Channel flow", "Settings", "Template"],
  AsyncJob: ["Job flow", "Settings", "Template"],
  CronJob: ["Schedule", "Settings", "Template"],
  Hosting: ["Routes", "Settings", "Template"],
  "CloudFormation stack": ["Resources", "Template"],
};

export function RuntimeEditor(props: NodeEditorProps) {
  const { kind, edit, template, changeTemplate, templateKey, templateResource, trace, node, settings } = props;
  const tabs = runtimeTabs[kind] ?? [];
  const [chosen, setChosen] = useState<string>();
  const tab = chosen && tabs.includes(chosen) ? chosen : tabs[0];
  if (!tab) return null;
  return <div className="runtime-editor">
    <EditorTabs tabs={tabs} active={tab} onChange={setChosen} label={`${kind} views`} />
    {(tabs.includes("Resources") || tabs.includes("Template")) && <div hidden={tab !== "Template" && tab !== "Resources"}>
      <TemplateEditor key={templateKey} body={template} onChange={edit ? changeTemplate : undefined}
        resource={templateResource} view={tab === "Resources" ? "Resources" : "Template"}
        visible={tab === "Resources" || tab === "Template"} openCode={() => setChosen("Template")} />
    </div>}
    {tab === "Settings" && <RuntimeForms props={props} />}
    {tab === "Data flow" && <ComputeFlow trace={trace} />}
    {tab === "Channel flow" && <RealtimeFlow settings={settings} node={node} edit={edit} />}
    {tab === "Job flow" && <AsyncJobFlow settings={settings} node={node} edit={edit} />}
    {tab === "Schedule" && <CronTimeline settings={settings} />}
    {tab === "Routes" && <HostingRoutes settings={settings} node={node} />}
  </div>;
}
