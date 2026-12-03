import { Download, PanelRight, Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EditorActivity } from "./data-link-panel";
import { isDraftLabel, maxDraftLabelLength } from "./draft-data";
import { erdError, erdPut, erdRequest } from "./erd-client";
import { erdLimits } from "./erd-data";
import type { SavedErd } from "./erd-data";
import { entityDescriptionLimit, ontologyDescriptionLimit, ontologyEndpoint, ontologyFromErd, ontologyKeys, ontologyTypes, parseOntology } from "./ontology-data";
import type {
  OntologyAttribute, OntologyDocument, OntologyEntity, OntologyRelationship, OntologyScope, ProjectOntology, SavedOntology,
} from "./ontology-data";
import { OntologyGraph } from "./ontology-graph";
import type { OntologySelection } from "./ontology-graph";
import { OntologyReferences } from "./ontology-references";
import { EntityAppearance } from "./ontology-appearance";
import { automaticEntityIcon, entityIconFallback } from "./ontology-icons";
import { useTablerIndex } from "./table-icon-picker";
import "./ontology-view.css";

function availableName(base: string, entries: { name: string }[]) {
  const names = new Set(entries.map(({ name }) => name.trim().toLowerCase()));
  let candidate = base;
  for (let n = 2; names.has(candidate.toLowerCase()); n++) candidate = `${base} ${n}`;
  return candidate;
}

function RelationshipDetails({ document, relationship, onChange, onRemove }: {
  document: OntologyDocument;
  relationship?: OntologyRelationship;
  onChange: (relationship: OntologyRelationship) => void;
  onRemove?: () => void;
}) {
  const [draft, setDraft] = useState({ name: "", source: "", target: "" });
  const fields = relationship ?? draft;
  const attributes = document.entities.flatMap((entity) => entity.attributes.map((attribute) => ({
    ...attribute, label: `${entity.name}.${attribute.name}`,
  })));
  const source = attributes.find(({ id }) => id === fields.source);
  function availableTargets(sourceId: string) {
    const from = attributes.find(({ id }) => id === sourceId);
    return attributes.filter(({ id, key, type }) => id !== sourceId && key !== "none" && type === from?.type
      && !document.relationships.some((edge) => edge.id !== relationship?.id && edge.source === sourceId && edge.target === id));
  }
  const targets = availableTargets(fields.source);
  const target = targets.find(({ id }) => id === fields.target);
  function edit(next: typeof draft) {
    if (relationship) onChange({ id: relationship.id, ...next });
    else setDraft(next);
  }
  return <section className="ontology-relation-form" aria-label={relationship ? "Relationship details" : "New relationship"}>
    <div className="ontology-section-heading">
      <h4>{relationship ? "Relationship" : "New relationship"}</h4>
      {onRemove && <button className="draft-button" type="button" onClick={onRemove}><Trash2 size={15} /> Remove relationship</button>}
    </div>
    <label className="draft-field">Relationship name
      <input value={fields.name} maxLength={maxDraftLabelLength} placeholder="e.g. belongs to"
        onChange={(event) => edit({ ...fields, name: event.target.value })} />
    </label>
    <label className="draft-field">Source attribute
      <select aria-label="Source attribute" value={source?.id ?? ""} onChange={(event) => {
        const sourceId = event.target.value;
        const targetStillFits = availableTargets(sourceId).some(({ id }) => id === fields.target);
        edit({ ...fields, source: sourceId, target: targetStillFits ? fields.target : "" });
      }}>
        <option value="">Select attribute</option>
        {attributes.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <label className="draft-field">Target identity or unique attribute
      <select aria-label="Target identity or unique attribute" value={target?.id ?? ""} disabled={!source} onChange={(event) => edit({ ...fields, target: event.target.value })}>
        <option value="">Select matching attribute</option>
        {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    {!relationship && <button className="draft-button" type="button"
      disabled={!isDraftLabel(fields.name) || !source || !target}
      onClick={() => {
        if (source && target) onChange({ id: crypto.randomUUID(), name: fields.name.trim(), source: source.id, target: target.id });
      }}><Plus size={15} /> Add relationship</button>}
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
    <label className="draft-field">Entity description
      <textarea rows={3} value={entity.description ?? ""} maxLength={entityDescriptionLimit}
        placeholder="What does this entity mean in this project?"
        onChange={(event) => onChange({ ...entity, description: event.target.value })} />
    </label>
    <OntologyReferences references={entity.references ?? []} onChange={(references) => onChange({ ...entity, references })} />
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

export function OntologyView({ tenant, project, onActivity, onProjectName }: OntologyScope & {
  onActivity: (activity: EditorActivity) => void;
  onProjectName: (project: string, name: string) => void;
}) {
  const scope = { tenant, project };
  const endpoint = ontologyEndpoint(scope);
  const [draft, setDraft] = useState<ProjectOntology>();
  const [saved, setSaved] = useState<ProjectOntology>();
  const [selected, select] = useState<OntologySelection>();
  const detailsHeading = useRef<HTMLElement>(null);
  function selectFromGraph(next: OntologySelection) {
    select(next);
    if (window.matchMedia("(max-width: 865px)").matches) detailsHeading.current?.scrollIntoView({ block: "nearest" });
  }
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [issue, setIssue] = useState<string>();
  const [attempt, retry] = useState(0);
  const dirty = !!draft && (draft.projectName !== saved?.projectName || draft.document !== saved?.document);
  const open = useCallback((model: ProjectOntology) => {
    setDraft(model);
    setSaved(model);
    const initial = model.document.entities.find(({ name }) => name === "Project") ?? model.document.entities[0];
    select(initial && { kind: "entity", id: initial.id });
  }, []);
  useEffect(() => { onActivity({ dirty, saving: busy }); }, [dirty, busy, onActivity]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(undefined);
    erdRequest<ProjectOntology>(endpoint, { signal: controller.signal }).then((model) => {
      if (!controller.signal.aborted) open(model);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoadError(erdError(error));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, attempt, open]);

  const model = draft?.document;
  const catalog = useTablerIndex();
  const icons = useMemo(() => new Map((model?.entities ?? []).map(({ id, name, iconId }) => [
    id, iconId ?? (catalog.index ? automaticEntityIcon(catalog.index, name) : entityIconFallback),
  ])), [model?.entities, catalog.index]);
  const entity = selected?.kind === "entity" ? model?.entities.find(({ id }) => id === selected.id) : undefined;
  const relationship = selected?.kind === "relationship" ? model?.relationships.find(({ id }) => id === selected.id) : undefined;
  const valid = !!draft && isDraftLabel(draft.projectName) && !!parseOntology(draft.document);
  async function copyErd() {
    if (!draft || busy) return;
    setIssue(undefined);
    setBusy(true);
    try {
      const erd = await erdRequest<SavedErd | null>("/api/data-model?" + new URLSearchParams(scope));
      if (!erd?.document.tables.length) { setIssue("This project has no saved ERD tables to copy."); return; }
      if (!window.confirm("Replace this Ontology draft with the saved ERD? Review the draft before saving.")) return;
      const copied = ontologyFromErd(erd.document);
      const previous = new Map(draft.document.entities.map((item) => [item.id, item]));
      const document = { ...copied, description: draft.document.description, entities: copied.entities.map((item) => {
        const old = previous.get(item.id);
        return old ? { ...old, ...item } : item;
      }) };
      setDraft({ ...draft, document });
      select({ kind: "entity", id: document.entities[0].id });
    } catch (error) { setIssue(erdError(error)); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!draft || !valid || !dirty || busy) return;
    setBusy(true);
    setIssue(undefined);
    try {
      const updated = await erdRequest<ProjectOntology>(endpoint, erdPut({
        id: draft.id, name: draft.name, expectedRevision: draft.revision, document: draft.document,
        ...(draft.projectName !== saved?.projectName && { projectName: draft.projectName }),
      }));
      setDraft(updated);
      setSaved(updated);
      onProjectName(project, updated.projectName);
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
    if (!attributeId) select(entities[0] && { kind: "entity", id: entities[0].id });
    change({ ...model, entities, relationships });
  }
  function saveRelationship(next: OntologyRelationship) {
    if (!model) return;
    const relationships = relationship
      ? model.relationships.map((edge) => edge.id === next.id ? next : edge)
      : [...model.relationships, next];
    change({ ...model, relationships });
    select({ kind: "relationship", id: next.id });
  }

  return <section className="workspace ontology-workspace" aria-label="Ontology workspace">
    <div className="ontology-body">
      {loading && <p role="status">Loading Ontology…</p>}
      {loadError && <><p role="alert">{loadError}</p>
        <button className="draft-button" type="button" onClick={() => retry((n) => n + 1)}>Retry</button></>}
      {issue && <p className="draft-alert" role="alert">{issue}</p>}
      {draft && model ? <>
        <header className="ontology-model-header">
          <div><h2>{saved?.projectName}</h2>
            <small role="status">{busy ? "Working…" : dirty ? "Unsaved changes" : `Saved revision ${draft.revision}`}</small>
          </div>
          <div className="draft-actions">
            <button className="draft-button" type="button" disabled={busy} onClick={() => void copyErd()}>Copy from saved ERD</button>
            {saved && <button className="draft-button" type="button" onClick={() => exportModel({ id: saved.id, name: saved.name, revision: saved.revision, document: saved.document })}><Download size={15} /> Export saved JSON</button>}
            <button className="draft-button draft-primary" type="button" disabled={busy || !dirty || !valid} onClick={() => void save()}>
              <Save size={15} /> Save Ontology
            </button>
          </div>
        </header>
        <fieldset className="ontology-form" disabled={busy}>
          <section className="ontology-section ontology-metadata" aria-label="Ontology details">
            <label className="draft-field">Project name
              <input value={draft.projectName} maxLength={maxDraftLabelLength}
                onChange={(event) => setDraft({ ...draft, projectName: event.target.value })} />
            </label>
            <label className="draft-field">Description
              <textarea rows={2} value={model.description} maxLength={ontologyDescriptionLimit}
                onChange={(event) => change({ ...model, description: event.target.value })} />
            </label>
          </section>
          <div className="ontology-composer">
            <OntologyGraph document={model} selection={selected} onSelect={selectFromGraph} icons={icons} />
            <aside className="ontology-inspector" aria-label="Details">
              <header className="ontology-inspector-heading" ref={detailsHeading}><PanelRight size={17} aria-hidden="true" /><h3>Details</h3></header>
              <div className="ontology-inspector-actions">
                <button className="draft-button" type="button" disabled={model.entities.length >= erdLimits.tables} onClick={() => {
                  const id = crypto.randomUUID();
                  change({ ...model, entities: [...model.entities, {
                    id, name: availableName("Entity", model.entities), description: "", attributes: [],
                  }] });
                  select({ kind: "entity", id });
                }}><Plus size={15} /> Add entity</button>
                <button className="draft-button" type="button" disabled={model.relationships.length >= erdLimits.foreignKeys
                  || selected?.kind === "new-relationship"} onClick={() => select({ kind: "new-relationship" })}>
                  <Plus size={15} /> New relationship
                </button>
              </div>
              {entity && <>
                <EntityAppearance key={entity.id} entity={entity} icon={icons.get(entity.id) ?? entityIconFallback}
                  catalog={catalog} queryKey={JSON.stringify(["ontology", tenant, project, entity.id])}
                  onChange={(next) => change({ ...model, entities: model.entities.map((item) => item.id === next.id ? next : item) })} />
                <EntityDetails entity={entity}
                  onChange={(next) => change({ ...model, entities: model.entities.map((item) => item.id === next.id ? next : item) })}
                  onRemove={() => remove(entity)} onRemoveAttribute={(id) => remove(entity, id)} />
              </>}
              {(relationship || selected?.kind === "new-relationship") &&
                <RelationshipDetails key={relationship?.id ?? "new"} document={model} relationship={relationship}
                  onChange={saveRelationship} onRemove={relationship ? () => {
                    change({ ...model, relationships: model.relationships.filter(({ id }) => id !== relationship.id) });
                    const [first] = model.entities;
                    select(first && { kind: "entity", id: first.id });
                  } : undefined} />}
              {!entity && !relationship && selected?.kind !== "new-relationship" &&
                <p className="ontology-hint">Select an entity or relationship to edit it.</p>}
            </aside>
          </div>
          {!valid && <p className="ontology-hint">Check the project and entity names, relationship fields, and citations before saving.</p>}
        </fieldset>
      </> : null}
    </div>
  </section>;
}
