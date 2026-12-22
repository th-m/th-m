// Shared by the gallery, static build and article registry. Keep this file free
// of runtime components so listing projects never loads the visualizations.
export const toolProjects = [
  {
    id: "embedding-explorer",
    slug: "embedding-explorer",
    title: "Embedding Explorer",
    label: "Embedding explorer",
    description: "Pick a token from a sample of GPT-2’s vocabulary to see its six nearest neighbors and how closely they match.",
  },
  {
    id: "semantic-composition",
    slug: "semantic-composition",
    title: "Semantic Composition",
    label: "Semantic composition",
    description: "What happens when you add “royal” to “man”? Combine words and watch the result move through a three-dimensional model of meaning.",
  },
  {
    id: "llm-explorer",
    slug: "llm-explorer",
    title: "LLM Explorer",
    label: "LLM explorer",
    description: "Watch a sentence take shape one token at a time. Compare decoding strategies and step through a training example.",
  },
  {
    id: "relationship-graph",
    slug: "relationship-graph-explorer",
    title: "Relationship Graph Explorer",
    label: "Relationship graph",
    description: "Choose a graph and select a claim to trace its connections. Follow the evidence without editing the original graph.",
  },
  {
    id: "set-atlas-explorer",
    slug: "set-atlas",
    title: "Set Atlas",
    label: "Set atlas",
    description: "Choose a TypeScript snippet and see its types drawn as sets. Select a region to inspect the relationships or export the diagram as an SVG.",
  },
] as const;

export type ToolProject = (typeof toolProjects)[number];
