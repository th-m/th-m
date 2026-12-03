const reference = "https://docs.aws.amazon.com/cdk/blocks/devguide/building-blocks-reference.html";

export const blockCategories = {
  auth: { label: "Auth", anchor: "authentication" },
  data: { label: "Data", anchor: "data-storage" },
  "realtime-async": { label: "Realtime and async", anchor: "realtime-and-async" },
  ai: { label: "AI", anchor: "ai" },
  communication: { label: "Communication", anchor: "communication" },
  configuration: { label: "Configuration", anchor: "configuration" },
  observability: { label: "Observability", anchor: "observability" },
  hosting: { label: "Hosting", anchor: "hosting" },
  apps: { label: "Apps" },
} as const;

export type BlockCategory = keyof typeof blockCategories;

function block(name: string, slug: string, category: Exclude<BlockCategory, "apps">) {
  return {
    id: `@aws-cdk-blocks/bb-${slug}@1.0.0#${name}`,
    name,
    category,
    href: `${reference}#${blockCategories[category].anchor}`,
  };
}

export const apiDraftType = "app-platform:api";
export const uiDraftType = "app-platform:ui";

export const draftBlocks = [
  block("Auth", "auth", "auth"),
  block("KVStore", "kv-store", "data"),
  block("Database", "database", "data"),
  block("FileBucket", "file-bucket", "data"),
  block("Realtime", "realtime", "realtime-async"),
  block("AsyncJob", "async-job", "realtime-async"),
  block("CronJob", "cron-job", "realtime-async"),
  block("Compute", "compute", "realtime-async"),
  block("Agent", "agent", "ai"),
  block("KnowledgeBase", "knowledge-base", "ai"),
  block("EmailClient", "email-client", "communication"),
  block("AppSetting", "app-setting", "configuration"),
  block("Secret", "secret", "configuration"),
  block("Metrics", "metrics", "observability"),
  block("Logger", "logger", "observability"),
  block("Tracer", "tracer", "observability"),
  block("Dashboard", "dashboard", "observability"),
  { id: "aws-cdk-blocks@1.0.1/cdk#Hosting", name: "Hosting", category: "hosting", href: `${reference}#hosting` },
  { id: apiDraftType, name: "API", category: "apps" },
  { id: uiDraftType, name: "UI", category: "apps" },
] as const;

const blockById = new Map(draftBlocks.map((item) => [item.id, item]));

export const liveDraftTypes = {
  app: "Nx app",
  environment: "Environment",
  deployment: "Deployment",
  stack: "CloudFormation stack",
  vector_index: "S3 vector index",
} as const;

export function findDraftBlock(id: string) {
  return blockById.get(id);
}

export function draftTypeLabel(id: string) {
  return findDraftBlock(id)?.name ?? liveDraftTypes[id as keyof typeof liveDraftTypes] ?? id;
}

export function isDraftNodeType(id: string) {
  return blockById.has(id) || Object.hasOwn(liveDraftTypes, id);
}

export const fileBucketDraftType = "@aws-cdk-blocks/bb-file-bucket@1.0.0#FileBucket";
export const databaseDraftType = "@aws-cdk-blocks/bb-database@1.0.0#Database";
