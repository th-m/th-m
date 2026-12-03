import { parseNodeSettingsSave } from "../../node-editor-data.ts";
import type { NodeSettings } from "../../node-editor-data.ts";
import type { EditorKind } from "../contract.ts";
import { isSecretArn } from "./config-data.ts";

export const dataServiceKinds = [
  "KVStore", "FileBucket", "S3 vector index", "Auth", "Agent", "KnowledgeBase", "EmailClient", "AppSetting", "Secret",
] as const;

export type DataServiceKind = typeof dataServiceKinds[number];

export const fieldTypes = ["string", "number", "boolean"] as const;
export const authProviders = ["email", "oidc", "google", "apple", "facebook", "amazon", "saml"] as const;
export const corsMethods = ["GET", "PUT", "POST", "DELETE", "HEAD"] as const;

type FieldKind = typeof fieldTypes[number];
export type KeyField = { name: string; type: FieldKind };
export type KeyIndex = { name: string; partitionKey: string; sortKey: string };
type FieldCheck = (value: unknown) => boolean;

const nonblank = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const text = (value: unknown): value is string => typeof value === "string" && value.length <= 1_024;
const identifier = (value: unknown) => typeof value === "string" && /^[A-Za-z_][\w-]{0,99}$/.test(value);
const flag = (value: unknown) => typeof value === "boolean";
const integer = (min: number, max: number) => (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const option = (values: readonly string[]) => (value: unknown) => typeof value === "string" && values.includes(value);
const optional = (check: FieldCheck) => (value: unknown) => value === "" || check(value);
const equalList = (values: unknown[]): boolean => new Set(values).size === values.length;
const list = (check: FieldCheck, max = 50) => (value: unknown) =>
  Array.isArray(value) && value.length <= max && equalList(value) && value.every(check);
const reference = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_.:/@+-]{1,500}$/.test(value) &&
  !/^[a-z][a-z\d+.-]*:\/\//i.test(value);
const designNodeId = (value: unknown) => typeof value === "string" &&
  /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
const bareEmail = (value: unknown) => typeof value === "string" &&
  value.length <= 254 && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(value);

function url(value: unknown, protocols: string[], originOnly = false) {
  if (!nonblank(value) || value.length > 1_024) return false;
  try {
    const parsed = new URL(value);
    return protocols.includes(parsed.protocol) && !parsed.username && !parsed.password &&
      (!originOnly || parsed.origin === value);
  } catch {
    return false;
  }
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function shape(value: unknown, fields: Record<string, FieldCheck>, required: string[] = []) {
  return plainObject(value) && required.every((field) => Object.hasOwn(value, field)) &&
    Object.entries(value).every(([key, item]) => Object.hasOwn(fields, key) && fields[key](item));
}

function entries(check: FieldCheck, max: number): FieldCheck {
  return (value) => Array.isArray(value) && value.length <= max && value.every(check);
}

const keyField = (value: unknown): value is KeyField =>
  shape(value, { name: identifier, type: option(fieldTypes) }, ["name", "type"]);
const keyIndex = (value: unknown): value is KeyIndex =>
  shape(value, { name: identifier, partitionKey: identifier, sortKey: optional(identifier) }, ["name", "partitionKey", "sortKey"]);

export function keyFields(settings: NodeSettings): KeyField[] {
  return Array.isArray(settings.fields) ? settings.fields.filter(keyField) : [];
}

export function keyIndexes(settings: NodeSettings): KeyIndex[] {
  return Array.isArray(settings.indexes) ? settings.indexes.filter(keyIndex) : [];
}

export function keyQueryExample(settings: NodeSettings, index?: KeyIndex): string {
  const partition = index?.partitionKey ?? settingText(settings, "partitionKey");
  if (!partition) return 'get("example-001")';
  const example = keyFields(settings).find(({ name }) => name === partition)?.type === "number" ? "42" : '"example-001"';
  if (!index && !settingText(settings, "sortKey")) return `get({ ${JSON.stringify(partition)}: ${example} })`;
  const source = index ? `index: ${JSON.stringify(index.name)}, ` : "";
  return `query({ ${source}where: { ${JSON.stringify(partition)}: { equals: ${example} } } })`;
}

export function settingText(settings: NodeSettings, key: string): string {
  return typeof settings[key] === "string" ? settings[key] : "";
}

export function settingList(settings: NodeSettings, key: string): string[] {
  const value = settings[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export const secretSettingKeys = ["mode", "secretName", "providerRef", "generate", "allowRuntimeWrite"] as const;

const checks: Record<DataServiceKind, Record<string, FieldCheck>> = {
  KVStore: {
    fields: entries(keyField, 50), partitionKey: optional(identifier), sortKey: optional(identifier),
    indexes: entries(keyIndex, 20), ttlField: optional(identifier),
  },
  FileBucket: {
    mode: option(["managed", "existing"]),
    bucketName: optional((value) => typeof value === "string" && /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(value) &&
      !value.includes("..") && !/^\d+\.\d+\.\d+\.\d+$/.test(value)),
    versioned: flag, expirationDays: optional(integer(1, 36_500)),
    corsOrigins: list((value) => value === "*" || url(value, ["https:", "http:"], true), 20),
    corsMethods: list(option(corsMethods), corsMethods.length),
  },
  "S3 vector index": {
    vectorBucket: optional((value) => typeof value === "string" && (
      /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(value) ||
      /^arn:aws(?:-cn|-us-gov)?:s3vectors:[a-z0-9-]+:\d{12}:bucket\/[a-z0-9-]+$/.test(value)
    )),
    dimensions: optional(integer(1, 4_096)),
    embeddingDimensions: optional(integer(1, 4_096)),
    metric: option(["cosine", "euclidean"]), metadata: list(identifier),
    nonFilterable: list(identifier, 10), embeddingProducer: optional(designNodeId),
  },
  Auth: {
    store: option(["cognito", "builtin"]), provider: option(authProviders), mfa: option(["off", "optional", "required"]),
    groups: list(identifier), groupsClaim: optional(identifier), clientId: text,
    secretRef: optional((value) => designNodeId(value) || isSecretArn(value)),
    issuerUrl: optional((value) => url(value, ["https:"])), metadataUrl: optional((value) => url(value, ["https:"])),
  },
  Agent: {
    model: optional(reference), prompt: (value) => typeof value === "string" && value.length <= 8_000,
    tools: list(reference), knowledge: list(reference), approvals: list(reference),
  },
  KnowledgeBase: {
    sourceType: option(["workspace", "s3"]), source: optional((value) =>
      typeof value === "string" && value.length <= 512 && !/[\s\\]/.test(value)),
    chunking: option(["semantic", "fixed", "none"]), index: optional(reference),
  },
  EmailClient: {
    sender: optional(bareEmail), senderRef: optional(reference),
    subject: (value) => typeof value === "string" && value.length <= 200,
    body: (value) => typeof value === "string" && value.length <= 4_000,
  },
  AppSetting: {
    key: optional((value) => typeof value === "string" && /^[A-Za-z_][\w./-]{0,99}$/.test(value)),
    description: text,
    valueType: option(["string", "number", "boolean", "json"]),
    value: (value) => typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) ||
      (typeof value === "string" && value.length <= 4_000),
    overrides: entries(
      (value) => shape(value, { environment: identifier, value: (item) => checks.AppSetting.value(item) }, ["environment", "value"]), 20,
    ),
  },
  Secret: {
    mode: option(["managed", "existing"]),
    secretName: optional((value) => typeof value === "string" && /^[A-Za-z0-9/_+=.@-]{1,512}$/.test(value)),
    providerRef: optional(isSecretArn), generate: flag, allowRuntimeWrite: flag,
  },
};

export function isDataServiceKind(kind: string): kind is DataServiceKind {
  return dataServiceKinds.some((name) => name === kind);
}

function validateKeys(settings: NodeSettings) {
  const fields = keyFields(settings);
  const indexes = keyIndexes(settings);
  const partition = settingText(settings, "partitionKey");
  const sort = settingText(settings, "sortKey");
  const numericOrString = (field: string) => fields.some((item) => item.name === field && item.type !== "boolean");
  if (!equalList(fields.map(({ name }) => name))) return "Record field names must be unique.";
  if (!equalList(indexes.map(({ name }) => name))) return "Secondary index names must be unique.";
  if (sort && !partition) return "Assign a partition key before assigning a sort key.";
  if (partition && (!numericOrString(partition) || (sort && !numericOrString(sort)))) {
    return "Key fields must reference an existing string or number field.";
  }
  if (partition && partition === sort) return "Choose different partition and sort fields.";
  if (indexes.some(({ partitionKey, sortKey }) => !numericOrString(partitionKey) ||
    (!!sortKey && (!numericOrString(sortKey) || partitionKey === sortKey)))) {
    return "Each index needs a valid partition field and a distinct sort field when used.";
  }
  if (settings.ttlField && !fields.some(({ name, type }) => name === settings.ttlField && type === "number")) {
    return "Choose an existing number field for item expiration.";
  }
}

function validateBucket(settings: NodeSettings) {
  const origins = settingList(settings, "corsOrigins");
  const methods = settingList(settings, "corsMethods");
  if (settings.mode === "existing") {
    if (!nonblank(settings.bucketName)) return "Enter the existing bucket name.";
    if (["versioned", "expirationDays", "corsOrigins", "corsMethods"].some((key) => Object.hasOwn(settings, key))) {
      return "Managed bucket options cannot be set on an existing bucket.";
    }
    return;
  }
  if (settings.versioned === false && typeof settings.expirationDays === "number") {
    return "Noncurrent version retention requires bucket versioning.";
  }
  if (origins.length !== 0 && methods.length === 0) return "Choose at least one CORS method.";
  if (methods.length !== 0 && origins.length === 0) return "Enter at least one CORS origin.";
  if (origins.includes("*") && methods.some((method) => method !== "GET" && method !== "HEAD")) {
    return "Wildcard origins support only GET and HEAD.";
  }
}

function validateVectorIndex(settings: NodeSettings) {
  if (!nonblank(settings.vectorBucket)) return "Enter the parent vector bucket.";
  if (typeof settings.dimensions !== "number") return "Enter the index dimensions.";
  if (typeof settings.embeddingDimensions === "number" && settings.embeddingDimensions !== settings.dimensions) {
    return "Embedding dimensions must match the dimensions of the index.";
  }
  const metadata = settingList(settings, "metadata");
  if (settingList(settings, "nonFilterable").some((name) => !metadata.includes(name))) {
    return "Each excluded filter field must be a declared metadata field.";
  }
}

function validateAuth(settings: NodeSettings) {
  const store = settings.store ?? "cognito";
  const provider = settings.provider ?? "email";
  if (store === "builtin" && (provider !== "oidc" || (settings.mfa && settings.mfa !== "off") ||
    settingList(settings, "groups").length)) {
    return "Built-in sessions use OIDC and the provider’s groups claim.";
  }
  if (store === "cognito" && settings.groupsClaim) return "Cognito uses groups from its user pool.";
  if (provider === "saml" && !nonblank(settings.metadataUrl)) return "Enter the SAML metadata URL.";
  if (provider === "oidc" && !nonblank(settings.issuerUrl)) return "Enter the OIDC issuer URL.";
  if (provider !== "email" && provider !== "saml" && !nonblank(settings.clientId)) return "Enter the provider client ID.";
  if (store === "cognito" && provider !== "email" && provider !== "saml" && !nonblank(settings.secretRef)) {
    return "Choose the provider’s Secret reference.";
  }
}

export const isStructuredSettingValue = (value: unknown) => {
  if (typeof value !== "string") return false;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === "object" &&
      !!parseNodeSettingsSave({ expectedRevision: null, settings: { value: parsed } });
  } catch {
    return false;
  }
};

function validateAppSetting(settings: NodeSettings) {
  if (!nonblank(settings.key)) return "Enter a setting key.";
  const type = settings.valueType ?? "string";
  const value = (input: unknown) => type === "json" ? isStructuredSettingValue(input) : typeof input === type;
  if (!value(settings.value)) return type === "json" ? "Enter a JSON object or array with non-sensitive fields." : "Enter a value of the selected type.";
  if (Array.isArray(settings.overrides)) {
    const overrides = settings.overrides.filter((item): item is NodeSettings => plainObject(item));
    if (overrides.some((override) => !value(override.value))) return "Use the selected value type for each override.";
    if (!equalList(overrides.map((override) => override.environment))) return "Use one override per environment.";
  }
}

export function validateDataServices(kind: EditorKind, settings: NodeSettings): string | undefined {
  if (!isDataServiceKind(kind) || !Object.keys(settings).length) return;
  const invalid = Object.keys(settings).find((key) => !Object.hasOwn(checks[kind], key) || !checks[kind][key](settings[key]));
  if (invalid) return "Check the settings for an unsupported field or value.";
  switch (kind) {
    case "KVStore": return validateKeys(settings);
    case "FileBucket": return validateBucket(settings);
    case "S3 vector index": return validateVectorIndex(settings);
    case "Auth": return validateAuth(settings);
    case "Agent":
      if (settingList(settings, "approvals").some((tool) => !settingList(settings, "tools").includes(tool))) {
        return "Each approval must refer to a tool configured on this Agent.";
      }
      return;
    case "KnowledgeBase": {
      if (!nonblank(settings.source)) return "Enter the document source.";
      if (settings.sourceType === "s3" ? !/^s3:\/\/[a-z0-9.-]+(?:\/.*)?$/.test(settings.source) :
        !/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[\w./-]+$/.test(settings.source)) return "Enter a source of the selected type.";
      if (!nonblank(settings.index)) return "Enter the vector index reference.";
      return;
    }
    case "EmailClient":
      return nonblank(settings.sender) || nonblank(settings.senderRef) ? undefined : "Enter a sender address or an identity reference.";
    case "AppSetting": return validateAppSetting(settings);
    case "Secret":
      if (settings.mode === "existing") {
        if (!nonblank(settings.providerRef)) return "Enter an AWS Secrets Manager ARN.";
        if (settings.generate || settings.secretName) return "An existing secret uses its ARN and cannot generate a new value.";
      } else if (settings.providerRef) return "Select existing secret to use an AWS Secrets Manager ARN.";
      return;
  }
}
