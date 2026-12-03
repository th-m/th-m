import { useState } from "react";
import type { ComponentType } from "react";
import type { NodeEditorProps } from "../contract";
import { EditorTabs } from "../ui";
import { DashboardLayout } from "./dashboard";
import { isObservabilityKind } from "./settings";
import type { ObservabilityKind } from "./settings";
import { LoggerEvents, LoggerSettings, MetricDefinitions, MetricsCharts } from "./signals";
import { Instrumentation, TraceWaterfall } from "./tracing";
import "./style.css";

type View = { label: string; Component: ComponentType<NodeEditorProps> };
const views: Record<ObservabilityKind, readonly [View, View?]> = {
  Metrics: [{ label: "Charts", Component: MetricsCharts }, { label: "Definitions", Component: MetricDefinitions }],
  Logger: [{ label: "Events", Component: LoggerEvents }, { label: "Settings", Component: LoggerSettings }],
  Tracer: [{ label: "Waterfall", Component: TraceWaterfall }, { label: "Instrumentation", Component: Instrumentation }],
  Dashboard: [{ label: "Dashboard", Component: DashboardLayout }],
};

function ObservabilityViews({ kind, ...props }: NodeEditorProps & { kind: ObservabilityKind }) {
  const [primary, secondary] = views[kind];
  const [tab, setTab] = useState(primary.label);
  return <section className="observability-editor">
    {secondary && <EditorTabs tabs={[primary.label, secondary.label]} active={tab} onChange={setTab} />}
    <div hidden={tab !== primary.label}><primary.Component {...props} kind={kind} /></div>
    {secondary && <div hidden={tab !== secondary.label}><secondary.Component {...props} kind={kind} /></div>}
  </section>;
}

export function ObservabilityEditor(props: NodeEditorProps) {
  return isObservabilityKind(props.kind)
    ? <ObservabilityViews {...props} kind={props.kind} key={`${props.kind}:${props.node.id}`} />
    : null;
}
