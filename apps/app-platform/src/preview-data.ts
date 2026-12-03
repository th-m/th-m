import type { ErdDocument } from "./erd-data";

export type PreviewOperation = { id: string; revision: number; status: "queued" | "running" | "succeeded" | "failed"; issue?: string };
export type PreviewStatus = {
  state: "unbound" | "unreachable" | "healthy" | "drifted";
  observedAt?: string;
  database?: string;
  revision?: number;
  document?: ErdDocument;
  tables?: Array<{ name: string; columns: string[] }>;
  operation?: PreviewOperation;
};
export type PreviewChange = { description: string; sql: string };
export type PreviewReview = {
  id: string;
  database: string;
  revision: number;
  changes: PreviewChange[];
  blocked: string[];
};
