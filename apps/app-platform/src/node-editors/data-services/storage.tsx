import { useState } from "react";
import type { ObjectObservation } from "../../graph-data";
import type { NodeSettings } from "../../node-editor-data";
import type { NodeTarget } from "../../node-inspection";
import { RelationDiagram } from "../ui";
import { ChoiceField, displaySetting, FlagField, ListField, NumberField, ServiceChoiceList, ServiceFacts, settingNumber, TextField } from "./controls";
import type { ServiceProps } from "./controls";
import { corsMethods, fieldTypes, keyFields, keyIndexes, keyQueryExample, settingList, settingText } from "./settings";
import type { KeyField, KeyIndex } from "./settings";

const noChoice = { value: "", label: "None" };
const keyRoles = {
  partitionKey: "Partition key",
  sortKey: "Sort key",
};
type KeyRole = keyof typeof keyRoles;

export function KeyDesign({ settings, edit, changeSettings, node }: ServiceProps) {
  const [selection, setSelection] = useState("record");
  const [newField, setNewField] = useState("");
  const [newType, setNewType] = useState<KeyField["type"]>("string");
  const [newIndex, setNewIndex] = useState("");
  const fields = keyFields(settings);
  const indexes = keyIndexes(settings);
  const usableFields = fields.filter(({ type }) => type !== "boolean").map(({ name }) => name);
  const partition = settingText(settings, "partitionKey");
  const sort = settingText(settings, "sortKey");
  const nodes = [
    { id: "record", label: "Record", detail: `${fields.length} declared fields` },
    ...fields.map(({ name, type }) => ({ id: `field:${name}`, label: name, detail: type })),
    { id: "partitionKey", label: "Partition key", detail: partition || "String key by default" },
    { id: "sortKey", label: "Sort key", detail: sort || "Unassigned" },
    ...indexes.map((index) => ({
      id: `index:${index.name}`, label: index.name,
      detail: [index.partitionKey, index.sortKey].filter(Boolean).join(" · "),
    })),
  ];
  const edges = [
    ...fields.map(({ name }) => ({ from: "record", to: `field:${name}` })),
    ...Object.entries(keyRoles).flatMap(([key, label]) => {
      const field = settingText(settings, key);
      return fields.some(({ name }) => name === field) ? [{ from: `field:${field}`, to: key, label }] : [];
    }),
    ...indexes.flatMap((index) =>
      [[index.partitionKey, "Partition"], [index.sortKey, "Sort"]].flatMap(([field, label]) =>
        fields.some(({ name }) => name === field) ? [{ from: `field:${field}`, to: `index:${index.name}`, label }] : [])),
  ];
  const selectedField = fields.find(({ name }) => selection === `field:${name}`);
  const selectedIndex = indexes.find(({ name }) => selection === `index:${name}`);
  const selectedRole = Object.hasOwn(keyRoles, selection) ? selection as KeyRole : undefined;
  const referenced = (name: string) => name === partition || name === sort || name === settings.ttlField ||
    indexes.some((index) => name === index.partitionKey || name === index.sortKey);

  function setPrimary(role: KeyRole, field: string) {
    if (role === "partitionKey") {
      changeSettings({ ...settings, partitionKey: field, sortKey: field && sort !== field ? sort : "" });
    } else {
      changeSettings({ ...settings, sortKey: field });
    }
  }

  function listIndexes(next: KeyIndex[]) {
    changeSettings({ ...settings, indexes: next });
  }

  function addField() {
    if (!/^[A-Za-z_][\w-]{0,99}$/.test(newField) || fields.some((field) => field.name === newField)) return;
    changeSettings({ ...settings, fields: [...fields, { name: newField, type: newType }] });
    setSelection(`field:${newField}`);
    setNewField("");
  }

  function addIndex() {
    if (!/^[A-Za-z_][\w-]{0,99}$/.test(newIndex) || !usableFields.length || indexes.some((index) => index.name === newIndex)) return;
    listIndexes([...indexes, { name: newIndex, partitionKey: usableFields[0], sortKey: "" }]);
    setSelection(`index:${newIndex}`);
    setNewIndex("");
  }

  return <div className="service-split">
    <RelationDiagram label="Key and index design" nodes={nodes} edges={edges} selected={selection} onSelect={setSelection} />
    <section className="service-pane">
      <h3>{nodes.find(({ id }) => id === selection)?.label ?? "Record design"}</h3>
      {edit && selectedRole && <ChoiceField label={keyRoles[selectedRole]} value={settingText(settings, selectedRole)}
        options={[noChoice, ...usableFields.filter((name) => selectedRole !== "sortKey" || name !== partition)]}
        change={(field) => setPrimary(selectedRole, field)} disabled={selectedRole === "sortKey" && !partition} />}
      {selectedField && <>
        <ServiceFacts entries={[["Field type", selectedField.type], ["Primary role", selectedField.name === partition
          ? "Partition key" : selectedField.name === sort ? "Sort key" : "None"]]} />
        {edit && selectedField.type !== "boolean" && <div className="service-inline service-wrap">
          <button className="draft-button" type="button" onClick={() => setPrimary("partitionKey", selectedField.name)}>
            Use as partition key
          </button>
          <button className="draft-button" type="button" disabled={!partition || partition === selectedField.name}
            onClick={() => setPrimary("sortKey", selectedField.name)}>Use as sort key</button>
        </div>}
        {edit && <button className="draft-button" type="button" disabled={referenced(selectedField.name)}
          onClick={() => {
            changeSettings({ ...settings, fields: fields.filter(({ name }) => name !== selectedField.name) });
            setSelection("record");
          }}>Remove field</button>}
        {edit && referenced(selectedField.name) && <p className="service-muted">Clear the field’s key, index, or expiration role first.</p>}
      </>}
      {selectedIndex && (edit ? <>
        <ChoiceField label="Index partition field" value={selectedIndex.partitionKey} options={usableFields}
          change={(name) => listIndexes(indexes.map((index) => index !== selectedIndex ? index : {
            ...index, partitionKey: name, sortKey: name === index.sortKey ? "" : index.sortKey,
          }))} />
        <ChoiceField label="Index sort field" value={selectedIndex.sortKey}
          options={[noChoice, ...usableFields.filter((name) => name !== selectedIndex.partitionKey)]}
          change={(name) => listIndexes(indexes.map((index) => index !== selectedIndex ? index : { ...index, sortKey: name }))} />
        <button className="draft-button" type="button" onClick={() => {
          listIndexes(indexes.filter((index) => index !== selectedIndex));
          setSelection("record");
        }}>Remove index</button>
      </> : <ServiceFacts entries={[["Partition field", selectedIndex.partitionKey], ["Sort field", selectedIndex.sortKey || "None"]]} />)}
      {edit && selection === "record" && <>
        <div className="service-inline">
          <TextField label="Field name" value={newField} change={setNewField} limit={100} />
          <ChoiceField label="Field type" value={newType} options={fieldTypes}
            change={(type) => setNewType(type as KeyField["type"])} />
          <button className="draft-button" type="button" onClick={addField}
            disabled={!newField || fields.length >= 50 || !/^[A-Za-z_][\w-]*$/.test(newField) || fields.some(({ name }) => name === newField)}>
            Add field
          </button>
        </div>
        <div className="service-inline">
          <TextField label="Index name" value={newIndex} change={setNewIndex} limit={100} />
          <button className="draft-button" type="button" onClick={addIndex}
            disabled={!newIndex || !/^[A-Za-z_][\w-]*$/.test(newIndex) || indexes.length >= 20 ||
              usableFields.length === 0 || indexes.some(({ name }) => name === newIndex)}>Add index</button>
        </div>
      </>}
      {edit && node.status === "ready" && <p className="service-notice">Changing deployed keys may require replacing the store.</p>}
      <h4>Sample query</h4>
      <code className="service-code">{keyQueryExample(settings, selectedIndex)}</code>
    </section>
  </div>;
}

export function KeySettings({ settings, edit, changeSettings }: ServiceProps) {
  const ttl = settingText(settings, "ttlField");
  return <section className="service-pane">
    <h3>Record settings</h3>
    {edit ? <ChoiceField label="Item expiration field" value={ttl}
      options={[noChoice, ...keyFields(settings).filter(({ type }) => type === "number").map(({ name }) => name)]}
      change={(value) => changeSettings({ ...settings, ttlField: value })} />
      : <ServiceFacts entries={[["Expiration field in saved design", ttl || "None"]]} />}
  </section>;
}

const sampleObjects: ObjectObservation[] = [
  { key: "artifacts/bundle.zip", version: null },
  { key: "artifacts/manifest.json", version: null },
  { key: "uploads/example.txt", version: null },
];
type ObjectPrefix = {
  folders: Map<string, ObjectPrefix>;
  files: { object: ObjectObservation; label: string }[];
};

function objectTree(objects: ObjectObservation[]): ObjectPrefix {
  const root: ObjectPrefix = { folders: new Map(), files: [] };
  for (const object of objects) {
    const keyParts = object.key.split("/");
    const prefixDepth = Math.min(12, keyParts.length - 1);
    let prefix = root;
    for (const name of keyParts.slice(0, prefixDepth)) {
      let next = prefix.folders.get(name);
      if (!next) {
        next = { folders: new Map(), files: [] };
        prefix.folders.set(name, next);
      }
      prefix = next;
    }
    prefix.files.push({ object, label: keyParts.slice(prefixDepth).join("/") || object.key });
  }
  return root;
}

function recordKey(object: ObjectObservation) {
  return JSON.stringify([object.key, object.version]);
}

function PrefixItems({ tree, selected, onSelect }: {
  tree: ObjectPrefix;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  return <ul className="service-tree">
    {[...tree.folders].map(([folder, content]) => <li key={folder}>
      <details><summary>{folder}/</summary>
        <PrefixItems tree={content} selected={selected} onSelect={onSelect} />
      </details>
    </li>)}
    {tree.files.map(({ object, label }) => {
      const id = recordKey(object);
      return <li key={id}>
        <button type="button" className="draft-button" aria-pressed={selected === id}
          onClick={() => onSelect(id)}>{label}{object.version && <small> · {object.version}</small>}</button>
      </li>;
    })}
  </ul>;
}

export function BucketObjects({ node }: ServiceProps) {
  const [selection, setSelection] = useState<string>();
  const inventory = node.observation?.kind === "object_bucket" ? node.observation : undefined;
  const objects = inventory?.objects ?? sampleObjects;
  const selected = objects.find((object) => recordKey(object) === selection);
  return <div className="service-split">
    <section className="service-pane">
      <h3>Object prefixes</h3>
      {!inventory && <p className="service-muted">Sample inventory. Recorded object inventory is unavailable.</p>}
      {inventory?.truncated && <p className="service-muted">Showing the first {objects.length} recorded objects or versions.</p>}
      {objects.length
        ? <PrefixItems tree={objectTree(objects)} selected={selection} onSelect={setSelection} />
        : <p className="service-muted">No objects recorded.</p>}
    </section>
    <div>
      <section className="service-pane">
        <h3>Object metadata</h3>
        {selected ? <ServiceFacts entries={[[inventory ? "Object key" : "Sample object", selected.key],
          ["Version", selected.version ?? "No version recorded"]]} />
          : <p className="service-muted">Select an object to inspect its metadata.</p>}
      </section>
      <ServiceChoiceList label="Linked inputs" values={node.inputs.map((item) => item.name)} />
      <ServiceChoiceList label="Linked outputs" values={node.outputs.map((item) => item.name)} />
    </div>
  </div>;
}

export function BucketSettings({ settings, edit, changeSettings }: ServiceProps) {
  const mode = settingText(settings, "mode") || "managed";
  const methods = settingList(settings, "corsMethods");
  if (!edit) return <section className="service-pane">
    <h3>Saved bucket settings</h3>
    <ServiceFacts entries={[["Mode", settings.mode ? mode : "Supplied by the node design"], ["Bucket", settingText(settings, "bucketName")],
      ["Versioning", displaySetting(settings, "versioned")], ["Noncurrent retention days", displaySetting(settings, "expirationDays")],
      ["CORS origins", settingList(settings, "corsOrigins").join(", ")], ["CORS methods", methods.join(", ")]]} />
  </section>;
  return <section className="service-pane">
    <h3>Bucket settings</h3>
    <ChoiceField label="Bucket mode" value={mode}
      options={[{ value: "managed", label: "Managed bucket" }, { value: "existing", label: "Reference existing bucket" }]}
      change={(next) => changeSettings(next === "existing" ? { mode: next, bucketName: settingText(settings, "bucketName") } : { ...settings, mode: next })} />
    <TextField label={mode === "existing" ? "Existing bucket name" : "Bucket name"} value={settingText(settings, "bucketName")}
      change={(value) => changeSettings({ ...settings, bucketName: value })} limit={63} />
    {mode === "managed" ? <>
      <FlagField label="Enable versioning" checked={settings.versioned !== false}
        change={(value) => {
          const next: NodeSettings = { ...settings, versioned: value };
          if (!value) delete next.expirationDays;
          changeSettings(next);
        }} />
      {settings.versioned !== false && <NumberField label="Noncurrent retention days"
        value={settingNumber(settings, "expirationDays")} min={1} max={36_500}
        placeholder="90-day Block default" change={(value) => changeSettings({ ...settings, expirationDays: value })} />}
      {settings.versioned === false && typeof settings.expirationDays === "number" && <div className="service-notice">
        <p>Noncurrent version retention requires bucket versioning.</p>
        <button className="draft-button" type="button" onClick={() => {
          const next = { ...settings };
          delete next.expirationDays;
          changeSettings(next);
        }}>Clear retention</button>
      </div>}
      <ListField label="CORS origins" items={settingList(settings, "corsOrigins")} placeholder="https://app.example.com"
        change={(value) => changeSettings({ ...settings, corsOrigins: value })} />
      <fieldset><legend>CORS methods</legend>
        {corsMethods.map((method) => <FlagField key={method} label={method} checked={methods.includes(method)}
          change={(checked) => changeSettings({
            ...settings, corsMethods: checked ? [...methods, method] : methods.filter((item) => item !== method),
          })} />)}
      </fieldset>
    </> : <p className="service-muted">The referenced bucket owns its versioning, retention, and CORS settings.</p>}
  </section>;
}

function indexedLinks(items: NodeTarget["inputs"], prefix: string) {
  return [...new Map(items.map(({ name, id, type }) => [id, { id: `${prefix}:${id}`, label: name, detail: type }])).values()];
}

function embeddingSources(node: NodeTarget) {
  return [...new Map(node.inputs.map(({ name, id }) => [id, { value: id, label: name }])).values()];
}

export function VectorFlow({ node, settings }: ServiceProps) {
  const [selected, setSelected] = useState("index");
  const incoming = indexedLinks(node.inputs, "input");
  const outgoing = indexedLinks(node.outputs, "output");
  const recorded = node.observation?.kind === "vector_index" ? node.observation : undefined;
  const vectorBucket = settingText(settings, "vectorBucket");
  const producerId = settingText(settings, "embeddingProducer");
  const producer = embeddingSources(node).find(({ value }) => value === producerId);
  const dimensions = displaySetting(settings, "dimensions");
  const metric = settingText(settings, "metric");
  const nodes = [
    ...incoming,
    { id: "bucket", label: vectorBucket || "Parent vector bucket", detail: vectorBucket ? "Saved reference" : "Unresolved" },
    { id: "index", label: node.name, detail: recorded ? `${recorded.dimensions} recorded dimensions`
      : dimensions ? `${dimensions} design dimensions` : "Index dimensions unavailable" },
    ...outgoing,
  ];
  const edges = [
    ...incoming.map(({ id }) => ({ from: id, to: "index", label: id === `input:${producer?.value}` ? "Embedding producer" : "Input link" })),
    ...(vectorBucket ? [{ from: "bucket", to: "index", label: "Parent bucket" }] : []),
    ...outgoing.map(({ id }) => ({ from: "index", to: id, label: "Output link" })),
  ];
  const item = nodes.find(({ id }) => id === selected);
  return <div className="service-split">
    <RelationDiagram label="Vector index flow" nodes={nodes} edges={edges} selected={selected} onSelect={setSelected} />
    <section className="service-pane">
      <h3>{item?.label ?? "Index"}</h3>
      {selected === "index" ? <ServiceFacts entries={[
        ["Recorded dimensions", recorded && String(recorded.dimensions)],
        ["Recorded metric", recorded?.metric],
        ["Embedding model version", recorded?.modelVersion],
        ["Design dimensions", dimensions],
        ["Design distance metric", metric],
        ["Design metadata fields", settingList(settings, "metadata").join(", ")],
        ["Excluded from filtering", settingList(settings, "nonFilterable").join(", ")],
      ]} />
        : <p className="service-muted">{item?.detail}</p>}
      {!producer && <p className="service-muted">{producerId
        ? "The saved embedding producer is unresolved in this graph." : "No embedding producer is configured."}</p>}
    </section>
  </div>;
}

export function VectorSettings({ settings, edit, changeSettings, node }: ServiceProps) {
  function update(key: string, value: NodeSettings[string]) { changeSettings({ ...settings, [key]: value }); }
  const metadata = settingList(settings, "metadata");
  const nonFilterable = settingList(settings, "nonFilterable");
  const producerId = settingText(settings, "embeddingProducer");
  const producers = embeddingSources(node);
  const producer = producers.find(({ value }) => value === producerId);
  if (!edit) return <section className="service-pane">
    <h3>Saved index settings</h3>
    <ServiceFacts entries={[["Parent vector bucket", displaySetting(settings, "vectorBucket")],
      ["Embedding producer", producer?.label ?? (producerId ? "Unresolved in this graph" : "None configured")],
      ["Embedding dimensions", displaySetting(settings, "embeddingDimensions")], ["Data type", "float32"]]} />
  </section>;
  return <section className="service-pane">
    <h3>Index settings</h3>
    {(node.status === "ready" || node.observation?.kind === "vector_index") && <p className="service-notice">
      Changes to the bucket, dimensions, distance metric, or metadata configuration may require replacing the deployed index.
    </p>}
    <TextField label="Parent vector bucket name or ARN" value={settingText(settings, "vectorBucket")} change={(value) => update("vectorBucket", value)} />
    <ChoiceField label="Embedding producer" value={producerId} options={[noChoice,
      ...(producerId && !producer ? [{ value: producerId, label: "Unresolved in this graph" }] : []), ...producers]}
      change={(value) => update("embeddingProducer", value)} />
    <NumberField label="Index dimensions" value={settingNumber(settings, "dimensions")} min={1} max={4096}
      change={(value) => update("dimensions", value)} />
    <NumberField label="Embedding dimensions (if known)" value={settingNumber(settings, "embeddingDimensions")} min={1} max={4096}
      change={(value) => update("embeddingDimensions", value)} />
    <ChoiceField label="Distance metric" value={settingText(settings, "metric") || "cosine"} options={["cosine", "euclidean"]}
      change={(value) => update("metric", value)} />
    <ListField label="Metadata fields" items={metadata} change={(value) => changeSettings({
      ...settings, metadata: value, nonFilterable: nonFilterable.filter((name) => value.includes(name)),
    })} />
    {metadata.length > 0 && <fieldset><legend>Exclude from filtering</legend>
      {metadata.map((name) => <FlagField key={name} label={name} checked={nonFilterable.includes(name)}
        change={(checked) => update("nonFilterable", checked ? [...nonFilterable, name] : nonFilterable.filter((item) => item !== name))} />)}
    </fieldset>}
  </section>;
}
