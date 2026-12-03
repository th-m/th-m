import type { EnvironmentGraph, Resource } from "./graph-data.ts";

export const tenantNames: Record<string, string> = {
  "atlas-demo": "Atlas Demo",
  "juniper-demo": "Juniper Demo",
};

// Metadata from the built-in CDK Blocks catalog. Unmatched resources keep their native type.
export const resourceTypes: Record<Resource["kind"], {
  label: string;
  blockPackage?: string;
  documentation?: string;
}> = {
  stack: { label: "CloudFormation stack" },
  object_bucket: {
    label: "FileBucket",
    blockPackage: "@aws-cdk-blocks/bb-file-bucket@1.0.0",
    documentation: "https://docs.aws.amazon.com/cdk/blocks/devguide/bb-data-storage.html#filebucket",
  },
  vector_index: { label: "S3 vector index" },
};

export function displayName(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function activeDeployment(graph: EnvironmentGraph) {
  return graph.deployments.find(({ id }) => id === graph.environment.activeDeploymentId);
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
export const formatTime = (value: string) => `${dateFormat.format(new Date(value))} UTC`;
