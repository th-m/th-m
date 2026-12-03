import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { NodeEditorProps } from "../contract";
import { DataServicesEditor } from "./index";

const baseProps = {
  edit: false,
  settings: {},
  changeSettings: () => {},
  node: { id: "fixture-node", type: "Fixture", name: "Fixture", blockType: "fixture", tone: "data", inputs: [], outputs: [] },
} satisfies Omit<NodeEditorProps, "kind">;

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
