import { lazy, type ComponentType } from "react";
import type { ToolDrawerOptions } from "@th-m/ui";
import { toolProjects, type ToolProject } from "./catalog";

/**
 * Options passed to a tool's content component when opened programmatically
 * (e.g. an article asking the drawer to open a specific graph). The shared
 * shape lives in `@th-m/ui` so article pages can type their `openTool` calls.
 */
export type ToolOptions = ToolDrawerOptions;

export interface ToolRenderProps {
  options?: ToolOptions;
}

type ToolContent = ComponentType<ToolRenderProps>;

const explorers: Record<ToolProject["id"], ToolContent> = {
  "embedding-explorer": lazy(() => import("./embedding/EmbeddingExplorer").then(
    ({ EmbeddingExplorer }) => ({ default: EmbeddingExplorer }),
  )),
  "semantic-composition": lazy(() => import("@th-m/embedding-space/composition").then(
    ({ EmbeddingCompositionExplorer }) => ({ default: EmbeddingCompositionExplorer }),
  )),
  "llm-explorer": lazy(() => import("./llm-explorer/LlmExplorer").then(
    ({ LlmExplorer }) => ({ default: LlmExplorer }),
  )),
  "relationship-graph": lazy(() => import("./relationship-graph/RelationshipGraphExplorer").then(
    ({ RelationshipGraphExplorer }) => ({ default: RelationshipGraphExplorer }),
  )),
  "set-atlas-explorer": lazy(() => import("./set-atlas/SetAtlasExplorer").then(
    ({ SetAtlasExplorer }) => ({ default: SetAtlasExplorer }),
  )),
};

export type ToolDefinition = ToolProject & {
  eyebrow: string;
  content: ToolContent;
  fullPageHref?: string;
  fullPageLabel?: string;
};

export const toolRegistry: ToolDefinition[] = toolProjects.map((tool) => ({
  ...tool,
  content: explorers[tool.id],
  eyebrow: tool.id === "semantic-composition" ? "Developer tool" : "Auxiliary interactive",
  ...(tool.id === "semantic-composition" && {
    fullPageHref: "/embedding-space", fullPageLabel: "Open embedding atlas",
  }),
  ...(tool.id === "relationship-graph" && {
    fullPageHref: "/relationship-graph", fullPageLabel: "Open full canvas",
  }),
}));
