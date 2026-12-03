import { expect, test } from "bun:test";
import { Children, isValidElement } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseNodeSettingsSave } from "../../node-editor-data";
import type { NodeSettings } from "../../node-editor-data";
import type { NodeEditorProps } from "../contract";
import { AgentSettings, AuthSettings, KnowledgeSettings, RetrievalFlow } from "./application";
import { EmailEditor } from "./configuration";
import { DataServicesEditor } from "./index";
import { BucketSettings, VectorFlow, VectorSettings } from "./storage";
import { keyIndexes, keyQueryExample, validateDataServices } from "./settings";

const baseProps = {
  edit: false,
  settings: {},
  changeSettings: () => {},
  node: { id: "fixture-node", type: "Fixture", name: "Fixture", blockType: "fixture", tone: "data", inputs: [], outputs: [] },
} satisfies Omit<NodeEditorProps, "kind">;

function field<Value>(element: ReactNode, label: string): ((value: Value) => void) | undefined {
  if (!isValidElement<{ label?: string; change?: (value: Value) => void; children?: ReactNode }>(element)) return;
  if (element.props.label === label) return element.props.change;
  for (const child of Children.toArray(element.props.children)) {
    const change = field<Value>(child, label);
    if (change) return change;
  }
}

function editDesign(kind: NodeEditorProps["kind"], node: NodeEditorProps["node"] = baseProps.node, initial: NodeSettings = {}) {
  let settings = initial;
  return {
    props: () => ({ ...baseProps, node, edit: true, settings, changeSettings(next: NodeSettings) { settings = next; } }),
    save() {
      const input = JSON.parse(JSON.stringify({ expectedRevision: null, settings }));
      const saved = parseNodeSettingsSave(input);
      expect(saved).not.toBeNull();
      expect(validateDataServices(kind, saved!.settings)).toBeUndefined();
      return saved!.settings;
    },
  };
}

test("every data and service editor opens its visual view first", () => {
  const tabs = [
    ["KVStore", "Key design"], ["FileBucket", "Objects"], ["S3 vector index", "Index flow"],
    ["Auth", "Sign-in flow"], ["Agent", "Capabilities"], ["KnowledgeBase", "Retrieval flow"],
    ["Secret", "Bindings"],
  ] as const;
  for (const [kind, label] of tabs) {
    const html = renderToStaticMarkup(<DataServicesEditor {...baseProps} kind={kind} />);
    expect(html).toContain(`aria-pressed="true">${label}</button>`);
  }
  expect(renderToStaticMarkup(<DataServicesEditor {...baseProps} kind="AppSetting" />)).toContain("Value summary");
  expect(renderToStaticMarkup(<DataServicesEditor {...baseProps} kind="EmailClient" />)).toContain("Sample message");
});

test("EmailClient treats message preview as plain text", () => {
  const html = renderToStaticMarkup(<DataServicesEditor {...baseProps} kind="EmailClient" settings={{
    sender: "preview@example.com", body: "<img src=x onerror=alert(1)>",
  }} />);
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(html).not.toContain("<img src=x");
});

test("FileBucket uses the recorded prefix tree and labels truncation", () => {
  const html = renderToStaticMarkup(<DataServicesEditor {...baseProps} kind="FileBucket" node={{
    ...baseProps.node,
    observation: { kind: "object_bucket", truncated: true, objects: [{ key: "docs/guides/start.md", version: null }] },
  }} />);
  expect(html).toContain("docs/</summary>");
  expect(html).toContain("guides/</summary>");
  expect(html).toContain("start.md</button>");
  expect(html).toContain("Showing the first 1 recorded objects or versions.");
  expect(html).not.toContain("Sample inventory");
});

test("vector diagram keeps recorded metadata separate from the saved design", () => {
  const html = renderToStaticMarkup(<DataServicesEditor {...baseProps} kind="S3 vector index"
    settings={{ dimensions: 2048, metric: "euclidean" }} node={{
      ...baseProps.node,
      observation: { kind: "vector_index", dimensions: 1024, metric: "cosine", modelVersion: "fixture-embed-v1" },
    }} />);
  expect(html).toContain("<dt>Recorded dimensions</dt><dd>1024</dd>");
  expect(html).toContain("<dt>Design dimensions</dt><dd>2048</dd>");
  expect(html).toContain("<dt>Embedding model version</dt><dd>fixture-embed-v1</dd>");
});

test("KVStore saves assignments and gives a selected secondary index its own example", () => {
  const design = editDesign("KVStore", baseProps.node, {
    fields: [{ name: "tenant", type: "string" }, { name: "sequence", type: "number" }],
    partitionKey: "tenant", indexes: [{ name: "BySequence", partitionKey: "sequence", sortKey: "" }],
  });
  const saved = design.save();
  expect(keyQueryExample(saved)).toBe('get({ "tenant": "example-001" })');
  expect(keyQueryExample(saved, keyIndexes(saved)[0])).toBe('query({ index: "BySequence", where: { "sequence": { equals: 42 } } })');
  expect(validateDataServices("KVStore", { ...saved, indexes: [{ name: "BySequence", partitionKey: "missing", sortKey: "" }] }))
    .toMatch(/valid partition field/);
});

test("FileBucket clears version retention when versioning is switched off and hides managed fields for existing buckets", () => {
  const initial = { mode: "managed", bucketName: "example-bucket", versioned: true, expirationDays: 30 };
  const design = editDesign("FileBucket", baseProps.node, initial);
  field<boolean>(BucketSettings(design.props()), "Enable versioning")!(false);
  expect(design.save()).toEqual({ mode: "managed", bucketName: "example-bucket", versioned: false });
  expect(validateDataServices("FileBucket", { ...initial, versioned: false })).toMatch(/requires bucket versioning/);
  field<string>(BucketSettings(design.props()), "Bucket mode")!("existing");
  const saved = design.save();
  expect(saved).toEqual({ mode: "existing", bucketName: "example-bucket" });
  expect(renderToStaticMarkup(<BucketSettings {...baseProps} edit settings={saved} />)).not.toContain("Enable versioning");
});

const producer = "bc26ca6e-f8cc-412a-88b6-f50049b69605";
const vector = "e692fc46-5908-43e0-a261-80d48b9276ec";
const knowledge = "499de923-9538-4c12-80d4-78bcf2b29587";
const secret = "a064cef3-bd4f-4533-9821-dd931fc71e99";
const secretArn = "arn:aws:secretsmanager:us-east-1:123456789012:secret:demo";

function withInput(id: string, name: string, type: string): NodeEditorProps["node"] {
  return { ...baseProps.node, inputs: [{ key: id, id, name, type, tone: "data" }] };
}

test("Vector index saves a selected producer and distinguishes an unresolved graph link", () => {
  const node = withInput(producer, "Embed catalog", "Compute");
  const design = editDesign("S3 vector index", node, { vectorBucket: "example-vectors", dimensions: 1024, metric: "cosine" });
  field<string>(VectorSettings(design.props()), "Embedding producer")!(producer);
  const saved = design.save();
  expect(saved.embeddingProducer).toBe(producer);
  expect(renderToStaticMarkup(<VectorSettings {...baseProps} settings={saved} node={node} />)).toContain("Embed catalog");
  expect(renderToStaticMarkup(<VectorFlow {...baseProps} settings={saved} />)).toContain("saved embedding producer is unresolved");
  expect(validateDataServices("S3 vector index", { ...saved, embeddingDimensions: 512 })).toMatch(/must match/);
});

test("Auth mode changes clear another provider's credentials and accept an ARN beside linked choices", () => {
  const node = withInput(secret, "Saved client secret", "Secret");
  const design = editDesign("Auth", node, { store: "cognito", provider: "google", clientId: "google-client", secretRef: secret, mfa: "optional" });
  field<string>(AuthSettings(design.props()), "Identity store")!("builtin");
  expect(design.props().settings).toEqual({ store: "builtin", provider: "oidc" });
  expect(validateDataServices("Auth", design.props().settings)).toMatch(/issuer URL/);
  field<string>(AuthSettings(design.props()), "OIDC issuer URL")!("https://identity.example.com");
  field<string>(AuthSettings(design.props()), "Provider client ID")!("new-client");
  field<string>(AuthSettings(design.props()), "Secrets Manager ARN")!(secretArn);
  const saved = design.save();
  expect(saved.secretRef).toBe(secretArn);
  expect(renderToStaticMarkup(<AuthSettings {...baseProps} settings={saved} node={node} />)).toContain("new-client");
});

test("Auth displays only approved credential references", () => {
  const node = withInput(secret, "Saved client secret", "Secret");
  const renderReference = (secretRef: string) => renderToStaticMarkup(
    <AuthSettings {...baseProps} node={node} settings={{ provider: "google", secretRef }} />,
  );
  expect(renderReference(secret)).toContain("Saved client secret");
  expect(renderReference(secretArn)).toContain(secretArn);
  expect(renderReference(vector)).toContain("Unresolved Secret");
  const invalid = renderReference("invalid-test-value");
  expect(invalid).toContain("Invalid Secrets Manager reference");
  expect(invalid).not.toContain("invalid-test-value");
});

test("Agent reopens a saved prompt and flags a removed reference even if another node has the former title", () => {
  const node = withInput(knowledge, "Knowledge docs", "KnowledgeBase");
  const design = editDesign("Agent", node);
  field<string>(AgentSettings(design.props()), "System prompt")!("Use the approved docs only.");
  field<string>(AgentSettings(design.props()), "Add linked knowledge source")!(knowledge);
  const saved = design.save();
  expect(saved.knowledge).toEqual([knowledge]);
  const replacement = withInput(vector, "Knowledge docs", "KnowledgeBase");
  const reopened = renderToStaticMarkup(<AgentSettings {...baseProps} node={replacement} settings={saved} />);
  expect(reopened).toContain("Use the approved docs only.");
  expect(reopened).toContain(`Unresolved in this graph · ${knowledge}`);
  expect(validateDataServices("Agent", { ...saved, approvals: ["removed-tool"] })).toMatch(/approval/);
});

test("KnowledgeBase saves a connected vector ID and resolves only an index of the expected kind", () => {
  const node = withInput(vector, "Search catalog", "S3 vector index");
  const design = editDesign("KnowledgeBase", node);
  field<string>(KnowledgeSettings(design.props()), "Document source")!("docs/reference");
  field<string>(KnowledgeSettings(design.props()), "Linked vector index")!(vector);
  const saved = design.save();
  expect(saved.index).toBe(vector);
  expect(renderToStaticMarkup(<RetrievalFlow {...baseProps} node={node} settings={saved} />)).toContain("Search catalog");
  expect(renderToStaticMarkup(<RetrievalFlow {...baseProps} node={withInput(vector, "Search catalog", "FileBucket")} settings={saved} />))
    .toContain("Unresolved in this graph");
});

test("EmailClient updates its inert preview and preserves explicitly cleared sample fields on reopen", () => {
  const design = editDesign("EmailClient");
  const initial = EmailEditor(design.props());
  field<string>(initial, "Sender address")!("sender@example.com");
  field<string>(EmailEditor(design.props()), "Sample subject")!("A custom sample");
  const preview = renderToStaticMarkup(<EmailEditor {...design.props()} />);
  expect(preview).toContain("A custom sample");
  expect(preview).toContain("No verification recorded");
  expect(preview).not.toMatch(/<button[^>]*>Send/);
  field<string>(EmailEditor(design.props()), "Sample subject")!("");
  field<string>(EmailEditor(design.props()), "Sample body")!("");
  const reopened = renderToStaticMarkup(<EmailEditor {...baseProps} settings={design.save()} />);
  expect(reopened).toContain("Empty subject");
  expect(reopened).not.toContain("Your workspace is ready");
});
