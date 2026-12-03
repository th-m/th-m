export type TraceLocation = { line: number; column: number };

export type TraceStep = {
  id: string;
  kind: "served" | "operation" | "branch" | "source" | "unresolved";
  label: string;
  location: TraceLocation;
  binding?: string;
};

export type TraceLink = { from: string; to: string; label?: string };

export type HandlerTraceReport = {
  source: "workspace" | "deployed" | "sample" | "unavailable";
  revision: string | null;
  path?: string;
  sourceText?: string;
  message?: string;
  steps: TraceStep[];
  links: TraceLink[];
  durableFlow?: DurableTrace;
};

export type DurableTraceStep = {
  id: string;
  kind: "entry" | "step" | "wait" | "unresolved";
  label: string;
  detail?: string;
  location: TraceLocation;
};

export type DurableTrace = {
  status: "resolved" | "partial" | "unavailable";
  steps: DurableTraceStep[];
  links: TraceLink[];
  message?: string;
};
