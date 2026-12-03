import { describe, expect, test } from "bun:test";
import type { NodeSettings } from "../../node-editor-data";
import { validateDataServices } from "./settings";

describe("infrastructure data and service node settings", () => {
  test("reopens key design and rejects unresolved key, index, and expiration fields", () => {
    const design = {
      fields: [{ name: "tenant", type: "string" }, { name: "created", type: "number" }, { name: "active", type: "boolean" }],
      partitionKey: "tenant", sortKey: "created", ttlField: "created",
      indexes: [{ name: "ByDate", partitionKey: "created", sortKey: "tenant" }],
    };
    const saved: NodeSettings = JSON.parse(JSON.stringify(design));
    expect(validateDataServices("KVStore", saved)).toBeUndefined();
    expect(validateDataServices("KVStore", { ...saved, partitionKey: "active" })).toMatch(/string or number/);
    expect(validateDataServices("KVStore", { ...saved, ttlField: "tenant" })).toMatch(/number field/);
    expect(validateDataServices("KVStore", {
      ...saved, indexes: [{ name: "ByDate", partitionKey: "missing", sortKey: "" }],
    })).toMatch(/valid partition field/);
  });

  test("distinguishes managed storage settings from a referenced FileBucket", () => {
    expect(validateDataServices("FileBucket", { mode: "existing", bucketName: "example-artifacts" })).toBeUndefined();
    expect(validateDataServices("FileBucket", { mode: "existing", bucketName: "example-artifacts", versioned: true }))
      .toMatch(/Managed bucket options/);
    expect(validateDataServices("FileBucket", { corsOrigins: ["https://app.example.com"], corsMethods: ["PUT"] })).toBeUndefined();
    expect(validateDataServices("FileBucket", { corsOrigins: ["*"], corsMethods: ["PUT"] })).toMatch(/Wildcard/);
  });

  test("rejects mismatched vector dimensions and unknown filter fields", () => {
    const index = { vectorBucket: "demo-vectors", dimensions: 1024, embeddingDimensions: 1024,
      metric: "cosine", metadata: ["documentId", "text"], nonFilterable: ["text"] };
    expect(validateDataServices("S3 vector index", index)).toBeUndefined();
    expect(validateDataServices("S3 vector index", { ...index, embeddingDimensions: 512 })).toMatch(/match/);
    expect(validateDataServices("S3 vector index", { ...index, nonFilterable: ["unknown"] })).toMatch(/metadata/);
  });

  test("requires provider values for the chosen identity store and a typed secret reference", () => {
    const provider = { provider: "oidc", issuerUrl: "https://identity.example.com", clientId: "example" };
    expect(validateDataServices("Auth", { ...provider, store: "builtin", groupsClaim: "roles" })).toBeUndefined();
    expect(validateDataServices("Auth", { ...provider, store: "builtin", mfa: "required" })).toMatch(/Built-in/);
    expect(validateDataServices("Auth", { ...provider, store: "cognito" })).toMatch(/Secret reference/);
    expect(validateDataServices("Auth", { ...provider, store: "cognito", secretRef: "raw-credential" })).toBeDefined();
    expect(validateDataServices("Auth", {
      ...provider, store: "cognito", secretRef: "55fa0bb8-68a0-402c-bcb3-aafd7e08aa32",
    })).toBeUndefined();
  });

  test("stores one prompt with approvals referencing configured tools", () => {
    const settings = { prompt: "Use only supported tools.", tools: ["list-documents"], approvals: ["list-documents"] };
    expect(validateDataServices("Agent", JSON.parse(JSON.stringify(settings)))).toBeUndefined();
    expect(validateDataServices("Agent", { ...settings, tools: [] })).toMatch(/Approval/i);
  });

  test("requires supported document sources and an index", () => {
    expect(validateDataServices("KnowledgeBase", {
      sourceType: "s3", source: "s3://demo-documents/reference", index: "docs-index", chunking: "semantic",
    })).toBeUndefined();
    expect(validateDataServices("KnowledgeBase", { source: "docs/../../home", index: "docs-index" })).toMatch(/source/);
    expect(validateDataServices("KnowledgeBase", { source: "docs/reference" })).toMatch(/index/);
  });

  test("validates sender metadata while allowing inert sample message text", () => {
    expect(validateDataServices("EmailClient", { sender: "team@example.com", body: "<b>Sample HTML as text</b>" })).toBeUndefined();
    expect(validateDataServices("EmailClient", { subject: "No sender" })).toMatch(/sender/);
    expect(validateDataServices("EmailClient", { sender: "invalid" })).toBeDefined();
  });

  test("round-trips non-sensitive typed values and one override per environment", () => {
    expect(validateDataServices("AppSetting", {
      key: "featureEnabled", valueType: "boolean", value: false, overrides: [{ environment: "preview", value: true }],
    })).toBeUndefined();
    expect(validateDataServices("AppSetting", { key: "config", valueType: "json", value: '{"minimum":10}' })).toBeUndefined();
    expect(validateDataServices("AppSetting", { key: "config", valueType: "json", value: '{"token":"private"}' })).toMatch(/non-sensitive/);
    expect(validateDataServices("AppSetting", { key: "limit", valueType: "number", value: "0" })).toMatch(/selected type/);
  });

  test("persists Secret references and omits Secret values from the schema", () => {
    const providerRef = "arn:aws:secretsmanager:us-east-1:123456789012:secret:demo";
    expect(validateDataServices("Secret", { mode: "existing", providerRef })).toBeUndefined();
    expect(validateDataServices("Secret", { mode: "existing", providerRef, value: "sensitive" })).toBeDefined();
    expect(validateDataServices("Secret", { mode: "existing", providerRef: "literal-credential" })).toBeDefined();
    expect(validateDataServices("Secret", { mode: "existing", providerRef, generate: true })).toMatch(/cannot generate/);
  });
});
