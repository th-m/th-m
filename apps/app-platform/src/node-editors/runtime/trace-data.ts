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
};
