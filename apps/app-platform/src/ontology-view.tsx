import { Boxes, Download, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { EditorActivity } from "./data-link-panel";
import { isDraftLabel, maxDraftLabelLength } from "./draft-data";
import { erdError, erdPut, erdRequest } from "./erd-client";
import { erdLimits } from "./erd-data";
import type { SavedErd } from "./erd-data";
import { ontologyDescriptionLimit, ontologyEndpoint, ontologyFromErd, ontologyKeys, ontologyTypes, parseOntology } from "./ontology-data";
import type {
  OntologyAttribute, OntologyDocument, OntologyEntity, OntologyScope, OntologySummary, SavedOntology,
} from "./ontology-data";
import "./ontology-view.css";

type Model = Omit<SavedOntology, "revision"> & { revision: number | null };

const empty = (): OntologyDocument => ({ description: "", entities: [], relationships: [] });
const makeModel = (name = "New model", document = empty()): Model =>
  ({ id: crypto.randomUUID(), name, revision: null, document });

function availableName(base: string, entries: { name: string }[]) {
  const names = new Set(entries.map(({ name }) => name.trim().toLowerCase()));
  let candidate = base;
  for (let n = 2; names.has(candidate.toLowerCase()); n++) candidate = `${base} ${n}`;
  return candidate;
}

function Relationships({ document, onChange }: {
  document: OntologyDocument;
  onChange: (relationships: OntologyDocument["relationships"]) => void;
}) {
  const [name, setName] = useState("");
  const [sourceId, setSource] = useState("");
  const [targetId, setTarget] = useState("");
  const attributes = document.entities.flatMap((entity) => entity.attributes.map((attribute) => ({
    ...attribute, label: `${entity.name}.${attribute.name}`,
  })));
  const source = attributes.find(({ id }) => id === sourceId);
  const targets = attributes.filter(({ id, key, type }) => id !== sourceId && key !== "none" && type === source?.type
    && !document.relationships.some((relationship) => relationship.source === sourceId && relationship.target === id));
  const target = targets.find(({ id }) => id === targetId);
  const labels = new Map(attributes.map(({ id, label }) => [id, label]));
  return <section className="ontology-section" aria-label="Relationships">
    <h3>Relationships</h3>
    {document.relationships.length > 0 && <ul className="ontology-relationships">
      {document.relationships.map(({ id, name, source, target }) => <li key={id}>
        <span><strong>{name}</strong><small>{labels.get(source)} → {labels.get(target)}</small></span>
        <button className="draft-button" type="button" aria-label={`Remove relationship ${name}`}
          onClick={() => onChange(document.relationships.filter((row) => row.id !== id))}><Trash2 size={15} /></button>
      </li>)}
    </ul>}
    <div className="ontology-relation-form">
      <label className="draft-field">Relationship name
        <input value={name} maxLength={maxDraftLabelLength} placeholder="e.g. belongs to" onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="draft-field">Source attribute
        <select aria-label="Source attribute" value={source?.id ?? ""} onChange={(event) => { setSource(event.target.value); setTarget(""); }}>
          <option value="">Select attribute</option>
          {attributes.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="draft-field">Target identity or unique attribute
        <select aria-label="Target identity or unique attribute" value={target?.id ?? ""} disabled={!source} onChange={(event) => setTarget(event.target.value)}>
          <option value="">Select matching attribute</option>
          {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <button className="draft-button" type="button"
        disabled={!isDraftLabel(name) || !source || !target || document.relationships.length >= erdLimits.foreignKeys}
        onClick={() => {
          if (!source || !target) return;
          onChange([...document.relationships, { id: crypto.randomUUID(), name: name.trim(), source: source.id, target: target.id }]);
          setName(""); setTarget("");
        }}><Plus size={15} /> Add relationship</button>
    </div>
    {source && !targets.length && <p className="empty-history">The target needs a matching type and an identity or unique key.</p>}
  </section>;
}

function EntityDetails({ entity, onChange, onRemove, onRemoveAttribute }: {
  entity: OntologyEntity;
  onChange: (next: OntologyEntity) => void;
  onRemove: () => void;
  onRemoveAttribute: (id: string) => void;
}) {
  function editAttribute(attribute: OntologyAttribute) {
    onChange({ ...entity, attributes: entity.attributes.map((row) => row.id === attribute.id ? attribute : row) });
  }
  return <div className="ontology-entity">
    <div className="ontology-section-heading">
      <label className="draft-field">Entity name
        <input value={entity.name} maxLength={maxDraftLabelLength} onChange={(event) => onChange({ ...entity, name: event.target.value })} />
      </label>
      <button className="draft-button" type="button" onClick={onRemove}><Trash2 size={15} /> Remove entity</button>
    </div>
    <div className="ontology-section-heading"><h4>Attributes</h4>
      <button className="draft-button" type="button" disabled={entity.attributes.length >= erdLimits.fieldsPerTable}
        onClick={() => onChange({ ...entity, attributes: [...entity.attributes, {
          id: crypto.randomUUID(), name: availableName("attribute", entity.attributes), type: "string", key: "none", required: false,
        }] })}><Plus size={15} /> Add attribute</button>
    </div>
    {entity.attributes.map((attribute, index) => <fieldset className="ontology-attribute" key={attribute.id}>
      <legend>Attribute {index + 1}</legend>
      <label className="draft-field">Name
        <input value={attribute.name} maxLength={maxDraftLabelLength}
          onChange={(event) => editAttribute({ ...attribute, name: event.target.value })} />
      </label>
      <label className="draft-field">Type
        <select aria-label="Type" value={attribute.type} onChange={(event) => editAttribute({ ...attribute, type: event.target.value as OntologyAttribute["type"] })}>
          {Object.keys(ontologyTypes).map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label className="draft-field">Key
        <select aria-label="Key" value={attribute.key} onChange={(event) => {
          const key = event.target.value as OntologyAttribute["key"];
          editAttribute({ ...attribute, key, required: key === "identity" || attribute.required });
        }}>
          {ontologyKeys.map((key) => <option key={key} disabled={key === "identity"
            && entity.attributes.some((row) => row.id !== attribute.id && row.key === "identity")}>{key}</option>)}
        </select>
      </label>
      <label className="ontology-required"><input type="checkbox" checked={attribute.required} disabled={attribute.key === "identity"}
        onChange={(event) => editAttribute({ ...attribute, required: event.target.checked })} /> Required</label>
      <button className="draft-button" type="button" aria-label={`Remove attribute ${attribute.name}`} onClick={() => onRemoveAttribute(attribute.id)}>
        <Trash2 size={15} />
      </button>
    </fieldset>)}
  </div>;
}

function exportModel(model: SavedOntology) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ formatVersion: 1, ...model }, null, 2)], { type: "application/json" }));
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `${model.name.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "ontology"}.ontology.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OntologyView({ tenant, app, onActivity }: OntologyScope & { onActivity: (activity: EditorActivity) => void }) {
  const scope = { tenant, app };
  const endpoint = ontologyEndpoint(scope);
  const [models, setModels] = useState<OntologySummary[]>([]);
  const [draft, setDraft] = useState<Model>();
  const [saved, setSaved] = useState<SavedOntology>();
  const [selected, selectEntity] = useState<string>();
  const [listing, setListing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState<string>();
  const [issue, setIssue] = useState<string>();
  const [attempt, retry] = useState(0);
  const dirty = !!draft && (draft.id !== saved?.id || draft.name !== saved.name || draft.document !== saved.document);
  useEffect(() => { onActivity({ dirty, saving: busy }); }, [dirty, busy, onActivity]);
  useEffect(() => {
    const controller = new AbortController();
    setListing(true);
    setListError(undefined);
    erdRequest<OntologySummary[]>(endpoint, { signal: controller.signal }).then((rows) => {
      if (!controller.signal.aborted) setModels(rows);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setListError(erdError(error));
    }).finally(() => { if (!controller.signal.aborted) setListing(false); });
    return () => controller.abort();
  }, [endpoint, attempt]);

  const model = draft?.document;
  const entity = model?.entities.find(({ id }) => id === selected);
  const valid = !!draft && isDraftLabel(draft.name) && !!parseOntology(draft.document);
  const canLeave = () => !busy && (!dirty || window.confirm("Discard unsaved ontology edits?"));
  function open(model: Model, persisted?: SavedOntology) {
    setIssue(undefined);
    setDraft(model);
    setSaved(persisted);
    selectEntity(model.document.entities[0]?.id);
  }
  async function load(id: string) {
    if (!canLeave()) return;
    setIssue(undefined);
    setBusy(true);
    try {
      const model = await erdRequest<SavedOntology>(ontologyEndpoint(scope, id));
      open(model, model);
    } catch (error) { setIssue(erdError(error)); }
    finally { setBusy(false); }
  }
  async function copyErd() {
    if (!canLeave()) return;
    setIssue(undefined);
    setBusy(true);
    try {
      const erd = await erdRequest<SavedErd | null>("/api/data-model?" + new URLSearchParams(scope));
      if (!erd?.document.tables.length) { setIssue("This app has no saved ERD tables to copy."); return; }
      open(makeModel(availableName("Database model", models), ontologyFromErd(erd.document)));
    } catch (error) { setIssue(erdError(error)); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!draft || !valid || !dirty || busy) return;
    setBusy(true);
    setIssue(undefined);
    try {
      const updated = await erdRequest<SavedOntology>(endpoint, erdPut({
        id: draft.id, name: draft.name, expectedRevision: draft.revision, document: draft.document,
      }));
      setDraft(updated);
      setSaved(updated);
      const { id, name, revision } = updated;
      setModels((rows) => [...rows.filter((item) => item.id !== id), { id, name, revision }]
        .sort((a, b) => a.name.localeCompare(b.name)));
    } catch (error) { setIssue(erdError(error)); }
    finally { setBusy(false); }
  }
  function change(document: OntologyDocument) {
    setDraft((current) => current && { ...current, document });
  }
  function remove(entity: OntologyEntity, attributeId?: string) {
    if (!model) return;
    const ids = new Set(attributeId ? [attributeId] : entity.attributes.map(({ id }) => id));
    const relationships = model.relationships.filter(({ source, target }) => !ids.has(source) && !ids.has(target));
    if (relationships.length !== model.relationships.length && !window.confirm("Remove the associated relationships too?")) return;
    const entities = attributeId ? model.entities.map((item) => item.id === entity.id
      ? { ...item, attributes: item.attributes.filter(({ id }) => id !== attributeId) } : item)
      : model.entities.filter(({ id }) => id !== entity.id);
    if (!attributeId) selectEntity(entities[0]?.id);
    change({ ...model, entities, relationships });
  }
  return <section className="workspace ontology-workspace" aria-label="Ontology workspace">
    <aside className="ontology-library" aria-label="Model library">
      <div className="ontology-section-heading"><h2><Boxes size={17} /> Models</h2>
        <button className="draft-button draft-primary" type="button" disabled={busy || listing}
          onClick={() => { if (canLeave()) open(makeModel(availableName("New model", models))); }}><Plus size={15} /> New model</button>
      </div>
      {listing ? <p className="empty-history" role="status">Loading models…</p>
        : listError ? <><p className="empty-history" role="alert">{listError}</p>
          <button className="draft-button" type="button" onClick={() => retry((n) => n + 1)}>Retry</button></>
        : !models.length && <p className="empty-history">No saved models yet.</p>}
      <ul className="ontology-model-list">{models.map(({ id, name, revision }) => <li key={id}>
        <button type="button" aria-current={draft?.id === id} disabled={busy} onClick={() => void load(id)}>
          <strong>{name}</strong><small>Revision {revision}</small>
        </button>
      </li>)}</ul>
      <button className="draft-button" type="button" disabled={busy || listing} onClick={() => void copyErd()}>Copy from saved ERD</button>
    </aside>
    <div className="ontology-body">
      {issue && <p className="draft-alert" role="alert">{issue}</p>}
      {draft && model ? <>
        <header className="ontology-model-header">
          <div><h2>{draft.name.trim() || "Untitled model"}</h2>
            <small role="status">{busy ? "Working…" : dirty ? "Unsaved changes" : `Saved revision ${draft.revision}`}</small>
          </div>
          <div className="draft-actions">
            {saved && <button className="draft-button" type="button" onClick={() => exportModel(saved)}><Download size={15} /> Export saved JSON</button>}
            <button className="draft-button draft-primary" type="button" disabled={busy || !dirty || !valid} onClick={() => void save()}>
              <Save size={15} /> Save model
            </button>
          </div>
        </header>
        <fieldset className="ontology-form" disabled={busy}>
          <section className="ontology-section ontology-metadata" aria-label="Model details">
            <label className="draft-field">Model name
              <input value={draft.name} maxLength={maxDraftLabelLength}
                onChange={(event) => { const name = event.target.value; setDraft({ ...draft, name }); }} />
            </label>
            <label className="draft-field">Description
              <textarea rows={2} value={model.description} maxLength={ontologyDescriptionLimit}
                onChange={(event) => change({ ...model, description: event.target.value })} />
            </label>
          </section>
          <section className="ontology-section" aria-label="Entities">
            <div className="ontology-section-heading"><h3>Entities</h3>
              <button className="draft-button" type="button" disabled={model.entities.length >= erdLimits.tables} onClick={() => {
                const id = crypto.randomUUID();
                change({ ...model, entities: [...model.entities, {
                  id, name: availableName("Entity", model.entities), attributes: [],
                }] });
                selectEntity(id);
              }}><Plus size={15} /> Add entity</button>
            </div>
            {!model.entities.length && <p className="empty-history">Add an entity to define its attributes.</p>}
            <div className="ontology-entity-list">{model.entities.map((item) =>
              <button className="draft-button" type="button" aria-pressed={item.id === selected} key={item.id} onClick={() => selectEntity(item.id)}>
                {item.name || "Untitled entity"}
              </button>)}</div>
            {entity && <EntityDetails entity={entity}
              onChange={(next) => change({ ...model, entities: model.entities.map((item) => item.id === next.id ? next : item) })}
              onRemove={() => remove(entity)} onRemoveAttribute={(id) => remove(entity, id)} />}
          </section>
          <Relationships key={draft.id} document={model} onChange={(relationships) => change({ ...model, relationships })} />
          {!valid && model.entities.length > 0 && <p className="ontology-hint">Check model and entity names, attribute keys, and relationship targets before saving.</p>}
        </fieldset>
      </> : <div className="ontology-empty"><Boxes size={32} aria-hidden="true" /><h2>Define a reusable data model</h2>
        <p>Use entities, attributes, and relationships to describe your data. Import saved models from an infrastructure editor or export them as JSON.</p>
      </div>}
    </div>
  </section>;
}
