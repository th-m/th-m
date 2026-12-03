import { useId, useMemo, useState } from "react";
import { displayName, formatTime } from "../../graph-model";
import type { NodeSettings } from "../../node-editor-data";
import type { EditorKind, NodeEditorProps } from "../contract";
import { EditorTabs, RelationDiagram } from "../ui";
import {
  defaultDurableRetention, durableExecutionLimit, durableRetentionLimit, durableSettings, validateDurableConfig,
} from "./durable-config";
import type { DurableConfig } from "./durable-config";
import { describeDurableTemplate, stageDurableTemplate } from "./durable-template";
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
  const hintId = hint ? `${id}-hint` : undefined;
  return <div className="runtime-field">
    <label htmlFor={id}>{label}</label>
    {lines ? <textarea id={id} rows={lines} value={value} onChange={event => change(event.target.value)}
      aria-describedby={hintId} /> : <input id={id} value={value} onChange={event => change(event.target.value)}
      aria-describedby={hintId} />}
    {hint && <small id={hintId}>{hint}</small>}
  </div>;
}

function SelectField({ label, value, change, options }: {
  label: string; value: string; change: (value: string) => void; options: { value: string; label: string }[];
}) {
  const id = useId();
  return <div className="runtime-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => change(event.target.value)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>;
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

function DurableSettings({ props, openTemplate }: { props: NodeEditorProps; openTemplate: () => void }) {
  const { settings, changeSettings, template, templateResource, changeTemplate } = props;
  const raw = settings.durableConfig;
  const config = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const validConfig = durableSettings(config);
  const [stageIssue, setStageIssue] = useState<string>();
  const linked = useMemo(() => describeDurableTemplate(template ?? "", templateResource ?? ""), [template, templateResource]);
  const alreadyMatches = validConfig && linked.configuration
    && JSON.stringify(validConfig) === JSON.stringify(linked.configuration);

  function changeField(key: keyof DurableConfig, value: string | number | undefined) {
    const next = { ...config };
    if (value === undefined || value === "") delete next[key];
    else next[key] = value;
    setStageIssue(undefined);
    changeSettings({ ...settings, durableConfig: next });
  }

  function numericInput(key: "ExecutionTimeout" | "RetentionPeriodInDays", label: string, max: number, optional?: boolean) {
    return <label className="runtime-field"><span>{label}</span>
      <input type="number" min={1} max={max} step={1} required={!optional}
        placeholder={optional ? String(defaultDurableRetention) : undefined}
        value={typeof config[key] === "number" ? config[key] : ""}
        onChange={event => changeField(key, Number.isFinite(event.target.valueAsNumber) ? event.target.valueAsNumber : undefined)} />
    </label>;
  }

  function applyToTemplate() {
    if (!template || !templateResource || !validConfig || !changeTemplate) return;
    try {
      changeTemplate(stageDurableTemplate(template, templateResource, validConfig));
      setStageIssue(undefined);
      openTemplate();
    } catch (error) {
      setStageIssue(error instanceof Error ? error.message : "Could not stage DurableConfig.");
    }
  }

  return <section className="runtime-durable" aria-label="Durable execution settings">
    <h3>Durable execution</h3>
    <div className="runtime-form-grid">
      {numericInput("ExecutionTimeout", "Execution timeout (seconds)", durableExecutionLimit)}
      {numericInput("RetentionPeriodInDays", "Execution history retention (days)", durableRetentionLimit, true)}
      <TextField label="Durable execution KMS key ARN" value={stringSetting(config, "KMSKeyArn")}
        hint="Optional. Use a symmetric customer managed key in the function’s Region."
        change={value => changeField("KMSKeyArn", value.trim())} />
    </div>
    <p className="runtime-caption">The timeout covers the whole execution. History defaults to {defaultDurableRetention} days.
      Synchronous invocations and function URLs require a timeout of 1,800 seconds or less.</p>
    {!validConfig && <p className="runtime-caption">{validateDurableConfig(config)}</p>}
    {linked.eventFunction && <p className="runtime-caption">
      Enabling DurableConfig requires replacement if this event function already exists.
      {linked.hasFunctionName && " CloudFormation requires a new physical function name."}
    </p>}
    {linked.issue && <p className="runtime-caption">{linked.issue}</p>}
    {alreadyMatches && <p className="runtime-caption">The linked template has these settings.</p>}
    {stageIssue && <p className="runtime-caption" role="alert">{stageIssue}</p>}
    <button type="button" className="draft-button" disabled={!validConfig || !!linked.issue || !changeTemplate || !!alreadyMatches}
      onClick={applyToTemplate}>Stage DurableConfig in template</button>
  </section>;
}

function RuntimeForms({ props, openTemplate }: { props: NodeEditorProps; openTemplate: () => void }) {
  const { kind, settings, changeSettings, node } = props;
  const str = (key: string, fallback?: string) => stringSetting(settings, key, fallback);
  const num = (key: string, fallback: number) => numberSetting(settings, key, fallback);
  const flag = (key: string, fallback?: boolean) => booleanSetting(settings, key, fallback);
  const set = (key: string) => (value: NodeSettings[string]) => changeSettings({ ...settings, [key]: value });
  const handler = <TextField label="Handler path" value={str("handlerPath")} change={set("handlerPath")}
    hint="TypeScript file relative to this Nx project." />;

  if (!props.edit) return <RuntimeSettingsSummary kind={kind} settings={settings} node={node} />;
  switch (kind) {
    case "Compute": {
      const runtime = str("runtime", "serverless");
      function chooseRuntime(value: string) {
        const { durableConfig, ...previous } = settings;
        changeSettings({ ...previous, runtime: value, ...(value === "durable"
          && { durableConfig: durableConfig ?? { ExecutionTimeout: 3600 } }) });
      }
      return <div className="runtime-form">
        <div className="runtime-form-grid">
          <SelectField label="Runtime" value={runtime} change={chooseRuntime} options={[
            { value: "serverless", label: "Serverless" },
            { value: "durable", label: "Lambda Durable Functions" },
            { value: "container", label: "Container" },
          ]} />
          {handler}
          <TextField label="Handler export" value={str("handlerExport", "handler")} change={set("handlerExport")}
            hint="Enter an identifier or default." />
        </div>
        {runtime === "durable" && <DurableSettings props={props} openTemplate={openTemplate} />}
        <SourceBindings node={node} value={bindingSetting(settings)} change={set("sourceBindings")} />
      </div>;
    }
    case "Realtime":
      return <div className="runtime-form-grid">
        <TextField label="Namespace" value={str("namespace")} change={set("namespace")} />
        <TextField label="Channel name" value={str("channel")} change={set("channel")} />
        <TextField label="Message schema" value={str("messageSchema")} change={set("messageSchema")} lines={5}
          hint="Use a JSON Schema object with types, properties, and required fields to validate the sample message." />
        <TextField label="Sample message" value={str("messageExample")} change={set("messageExample")} lines={5} />
        <p className="runtime-caption">Realtime uses the project’s default compute.</p>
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
  const durable = text("runtime") === "durable" ? durableSettings(settings.durableConfig) : undefined;
  const data: Partial<Record<EditorKind, [string, string | number][]>> = {
    Compute: [["Runtime", durable ? "Lambda Durable Functions" : text("runtime", "Serverless")], ["Handler path", text("handlerPath")],
      ["Handler export", text("handlerExport", "handler")], ["Source bindings", Object.keys(bindingSetting(settings)).length],
      ...(durable ? [
        ["Execution timeout", `${durable.ExecutionTimeout} seconds`],
        ["Execution history retention", `${durable.RetentionPeriodInDays ?? defaultDurableRetention} days`],
        ["Durable execution key", durable.KMSKeyArn ?? "AWS-owned key"],
      ] as [string, string][] : [])],
    Realtime: [["Namespace", text("namespace")], ["Channel", text("channel")], ["Compute", "Project default"]],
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

const durableStepKind = {
  entry: "Handler entry", step: "Durable step", wait: "Durable wait", unresolved: "Unresolved",
};

function ComputeFlow({ trace, expectsDurable }: { trace?: HandlerTraceReport; expectsDurable: boolean }) {
  const [selected, setSelected] = useState<string>();
  const durableFlow = trace?.durableFlow;
  const durableStep = durableFlow?.steps.find(item => item.id === selected);
  const valueStep = trace?.steps.find(item => item.id === selected);
  const step = valueStep ?? durableStep;
  if (!trace) return <p className="node-editor-empty">The handler trace is not available yet.</p>;
  const provenance = { workspace: "Local Nx workspace", deployed: "Deployed revision", sample: "Sample", unavailable: "Unavailable" };
  const lines = trace.sourceText?.split(/\r?\n/) ?? [];
  const from = Math.max(0, (step?.location.line ?? 1) - 4);
  const binding = valueStep?.binding;
  return <div className="runtime-compute-flow">
    <p className="runtime-caption">
      <strong>{provenance[trace.source]}</strong>{trace.path && <> · <code>{trace.path}</code></>}{trace.revision && <> · <code>{trace.revision}</code></>}
    </p>
    {trace.message && <p role="status" className="runtime-caption">{trace.message}</p>}
    {(durableFlow || expectsDurable) && <section className="runtime-durable" aria-label="Durable workflow">
      <h3>Durable workflow</h3>
      {!durableFlow && <p className="runtime-caption">Durable workflow analysis is unavailable for this source.</p>}
      {durableFlow?.message && <p className="runtime-caption">
        {durableFlow.status === "partial" ? "Partial analysis · " : ""}{durableFlow.message}
      </p>}
      {!!durableFlow?.steps.length && <RelationDiagram label="Durable steps and waits"
        nodes={durableFlow.steps.map(item => ({ id: item.id, label: item.label,
          detail: [durableStepKind[item.kind], item.detail].filter(Boolean).join(" · ") }))}
        edges={durableFlow.links} selected={selected} onSelect={setSelected} />}
    </section>}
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
  const [selectedId, setSelectedId] = useState("channel");
  const channel = stringSetting(settings, "channel");
  const namespace = stringSetting(settings, "namespace");
  const inputs = node.inputs.map(item => ({ id: `publisher:${item.key}`, label: item.name, detail: item.type }));
  const outputs = node.outputs.map(item => ({ id: `subscriber:${item.key}`, label: item.name, detail: item.type }));
  const selected = [...inputs, ...outputs].find(item => item.id === selectedId);
  const show = Boolean(channel || namespace || inputs.length || outputs.length || edit);
  if (!show) return <p className="node-editor-empty">No channel or publisher and subscriber bindings are recorded.</p>;
  return <>
    <RelationDiagram label="Realtime channel flow" nodes={[
      ...inputs, { id: "channel", label: channel || "Channel", detail: namespace || "Namespace unavailable" }, ...outputs,
    ]} selected={selected?.id ?? "channel"} onSelect={setSelectedId} edges={[
      ...inputs.map(item => ({ from: item.id, to: "channel", label: "Publishes" })),
      ...outputs.map(item => ({ from: "channel", to: item.id, label: "Subscribes" })),
    ]} />
    <section className="runtime-inspection" aria-label="Channel inspector">
      <h3>{selected ? selected.label : channel || "Channel"}</h3>
      <p className="runtime-caption">{selected
        ? `${selected.id.startsWith("publisher:") ? "Publishes to" : "Subscribes to"} ${channel || "this channel"} · ${selected.detail}`
        : `Namespace · ${namespace || "Unavailable"}`}</p>
      <p className="runtime-caption">Realtime uses the project’s default compute.</p>
      <StructuredPreview title="Message schema" value={stringSetting(settings, "messageSchema")} />
      <StructuredPreview title="Sample message" value={stringSetting(settings, "messageExample")} />
    </section>
  </>;
}

function AsyncJobFlow({ settings, node, edit }: Pick<NodeEditorProps, "settings" | "node" | "edit">) {
  const [selectedId, setSelectedId] = useState("worker");
  const handler = stringSetting(settings, "handlerPath");
  const configured = edit || Object.keys(settings).some(key => key !== "stackNodeId" && key !== "templateLogicalId");
  if (!configured) return <p className="node-editor-empty">No job or worker configuration is recorded.</p>;
  const attempts = numberSetting(settings, "deliveryAttempts", 3);
  const trackStatus = booleanSetting(settings, "trackStatus");
  const nodes = [
    { id: "enqueue", label: "Enqueue" },
    { id: "queue", label: "Job queue" },
    { id: "worker", label: "Worker", detail: handler || "Handler unavailable" },
    { id: "dead-letter", label: "Dead-letter queue", detail: `After ${attempts} delivery ${attempts === 1 ? "attempt" : "attempts"}` },
  ];
  const edges = [{ from: "enqueue", to: "queue", label: "Submit" }, { from: "queue", to: "worker", label: "Process" },
    { from: "worker", to: "dead-letter", label: "Final attempt failed" }];
  if (attempts > 1) edges.push({ from: "worker", to: "queue", label: "Retry" });
  const selected = nodes.find(step => step.id === selectedId) ?? nodes[2];
  return <>
    <RelationDiagram label="Async job delivery and recovery" nodes={nodes} edges={edges} selected={selected.id} onSelect={setSelectedId} />
    <section className="runtime-inspection" aria-label="Job step inspector">
      <h3>{selected.label}</h3>
      {selected.id === "worker" && <p className="runtime-caption">Handler · {handler || "Unavailable"}</p>}
      {selected.id === "queue" && <p className="runtime-caption">Up to {numberSetting(settings, "batchSize", 10)} messages per batch
        · {numberSetting(settings, "batchWindow", 5)}s batching window</p>}
      {selected.id === "dead-letter" && <p className="runtime-caption">{selected.detail}</p>}
      {selected.id === "enqueue" && <>
        <p className="runtime-caption">{node.inputs.length ? `Linked senders · ${node.inputs.map(item => item.name).join(", ")}` : "No linked senders."}</p>
        <StructuredPreview title="Sample payload" value={stringSetting(settings, "payload")} />
      </>}
      {trackStatus && <p className="runtime-caption">Status tracking enabled · No job runs recorded</p>}
    </section>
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

function RouteTree({ branch, selected, select }: {
  branch: RouteBranch; selected?: string; select: (path: string) => void;
}) {
  const children = Array.from(branch.children.values()).sort((a, b) => a.path.localeCompare(b.path));
  const choose = branch.destination && <button type="button" className="draft-button" aria-pressed={selected === branch.path}
    aria-label={`Inspect route ${branch.path}`} onClick={() => select(branch.path)}>
    <code>{branch.path}</code><small>{branch.destination}</small>
  </button>;
  return <li>{children.length > 0 ? <details open><summary><code>{branch.path}</code></summary>
    {choose}
    <ul>{children.map(item => <RouteTree key={item.path} branch={item} selected={selected} select={select} />)}</ul>
  </details> : choose}</li>;
}

function RecordedRuntimeStatus({ node }: { node: NodeEditorProps["node"] }) {
  return node.status && <p className="runtime-caption">Recorded state · {displayName(node.status)}
    {node.statusChangedAt && <> · <time dateTime={node.statusChangedAt}>{formatTime(node.statusChangedAt)}</time></>}
  </p>;
}

function HostingRoutes({ settings, node, edit }: Pick<NodeEditorProps, "settings" | "node" | "edit">) {
  const [selectedPath, setSelectedPath] = useState<string>();
  const draftRoutes = stringSetting(settings, "routeDeclarations");
  const backendId = stringSetting(settings, "backendNodeId");
  const backend = connectionOptions(node).find(item => item.value === backendId)?.label;
  const tree: RouteBranch = { path: "/", children: new Map() };
  let routes: ReturnType<typeof parseHostRoutes> = [];
  let invalid = false;
  try {
    routes = parseHostRoutes(draftRoutes);
    for (const route of routes) {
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
    invalid = true;
  }
  const selected = routes.find(item => item.path === selectedPath) ?? routes[0];
  return <>
    {!edit && <>
      <p className="runtime-caption">Site address unavailable</p>
      <RecordedRuntimeStatus node={node} />
    </>}
    {invalid ? <p className="node-editor-empty">The route declarations could not be read. Review Settings.</p>
      : selected ? <>
        <ul className="runtime-route-tree" aria-label="Hosting route tree">
          <RouteTree branch={tree} selected={selected.path} select={setSelectedPath} />
        </ul>
        <section className="runtime-inspection" aria-label="Route inspector">
          <h3><code>{selected.path}</code></h3>
          <p className="runtime-caption">Destination · {selected.destination}</p>
          {selected.destination === "backend" && <p className="runtime-caption">Backend · {backend || "Binding unavailable"}</p>}
        </section>
      </> : <p className="node-editor-empty">No hosting route declarations are recorded.</p>}
  </>;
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
  const expectsDurable = kind === "Compute" && settings.runtime === "durable";
  if (!tab) return null;
  return <div className="runtime-editor">
    <EditorTabs tabs={tabs} active={tab} onChange={setChosen} label={`${kind} views`} />
    {(tabs.includes("Resources") || tabs.includes("Template")) && <div hidden={tab !== "Template" && tab !== "Resources"}>
      <TemplateEditor key={templateKey} body={template} onChange={edit ? changeTemplate : undefined}
        resource={templateResource} view={tab === "Resources" ? "Resources" : "Template"}
        visible={tab === "Resources" || tab === "Template"} openCode={() => setChosen("Template")} />
      {expectsDurable && templateResource && <p className="runtime-caption">
        Adding DurableConfig to an already deployed event function requires CloudFormation replacement.
      </p>}
    </div>}
    {tab === "Settings" && <RuntimeForms props={props} openTemplate={() => setChosen("Template")} />}
    {tab === "Data flow" && <ComputeFlow trace={trace} expectsDurable={expectsDurable} />}
    {tab === "Channel flow" && <RealtimeFlow settings={settings} node={node} edit={edit} />}
    {tab === "Job flow" && <AsyncJobFlow settings={settings} node={node} edit={edit} />}
    {tab === "Schedule" && <CronTimeline settings={settings} />}
    {tab === "Routes" && <HostingRoutes settings={settings} node={node} edit={edit} />}
    {kind === "CloudFormation stack" && !edit && <section className="runtime-inspection" aria-label="Stack observations">
      <h3>Stack observations</h3>
      <RecordedRuntimeStatus node={node} />
      <p className="runtime-caption">Provider stack events unavailable</p>
    </section>}
  </div>;
}
