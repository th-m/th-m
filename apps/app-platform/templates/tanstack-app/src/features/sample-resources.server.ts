import type { Resource } from "./resource";

export const sampleResources: readonly Resource[] = [
  {
    id: "web-stack",
    name: "web-stack",
    kind: "CloudFormation stack",
    status: "Planned",
    description: "Groups the resources for the sample web application. Open the local workbench to inspect a CloudFormation template.",
  },
  {
    id: "artifacts",
    name: "artifacts",
    kind: "File bucket",
    status: "Ready",
    description: "Stores build artifacts and other files for this sample environment.",
  },
  {
    id: "document-search",
    name: "document-search",
    kind: "Vector index",
    status: "Planned",
    description: "Indexes document embeddings so an application can look up related documents.",
  },
];
