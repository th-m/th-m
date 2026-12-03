import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import type { XYPosition } from "@xyflow/react";
import { Database, PanelRight, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { maxDraftLabelLength } from "./draft-data";
import { EditorDock } from "./editor-dock";
import { PublishControl } from "./preview-controls";
import { DataLinkPanel } from "./data-link-panel";
import type { EditorActivity } from "./data-link-panel";
import { ErdCanvas } from "./erd-canvas";
import type { TableNode } from "./erd-canvas";
import { erdError, erdPut, erdRequest, ErdRequestError } from "./erd-client";
import { canReference, erdLimits, fieldKeys, fieldTypes, parseErd } from "./erd-data";
import type { ErdDocument, ErdField, ErdTable, ForeignKey, SavedErd } from "./erd-data";
import { arrangeErdTables, placeNewTable } from "./erd-layout";
import { GraphConnections, graphTone, NodeIcon, useGraphReveal } from "./graph-chrome";
import type { ConnectionRow } from "./graph-chrome";
import { automaticTableIcon, tableIconFallback } from "./table-icon-search";
import { TableIconControl, useTablerIndex } from "./table-icon-picker";
import { OntologyImport } from "./ontology-import";
import { mergeOntology } from "./ontology-erd";
import type { SavedOntology } from "./ontology-data";

function tableConnections(table: ErdTable, document: ErdDocument): ConnectionRow[] {
  const fields = new Map(document.tables.flatMap((owner) => owner.fields.map((field) => [field.id, { owner, field }] as const)));
  return document.foreignKeys.flatMap((edge) => {
    const source = fields.get(edge.sourceField);
    const target = fields.get(edge.targetField);
    if (!source || !target) return [];
    const other = source.owner.id === table.id ? target : target.owner.id === table.id ? source : undefined;
    return other ? [{ key: edge.id, id: other.owner.id, name: other.owner.name,
      type: `${source.field.name} → ${target.field.name}`, tone: "database" }] : [];
  });
}

type ModelVersion = { revision: number | null; document: ErdDocument };
const emptyModel: ModelVersion = { revision: null, document: { tables: [], foreignKeys: [] } };

function nextName(base: string, items: { name: string }[]) {
  const names = new Set(items.map(({ name }) => name.trim().toLowerCase()));
  let name = base;
  for (let index = 2; names.has(name.toLowerCase()); index++) name = `${base}_${index}`;
  return name;
}

function ForeignKeyEditor({ table, document, onAdd, onRemove }: {
  table: ErdTable;
  document: ErdDocument;
  onAdd: (sourceField: string, targetField: string) => void;
  onRemove: (id: string) => void;
}) {
  const [sourceId, setSource] = useState("");
  const [targetId, setTarget] = useState("");
  const source = table.fields.find(({ id }) => id === sourceId);
  const fields = document.tables.flatMap((owner) => owner.fields.map((field) => ({
    ...field, qualifiedName: `${owner.name}.${field.name}`,
  })));
  const targets = fields.filter((field) => canReference(source, field)
    && !document.foreignKeys.some((edge) => edge.sourceField === sourceId && edge.targetField === field.id));
  const target = targets.find(({ id }) => id === targetId);
  const outgoing = document.foreignKeys.filter(({ sourceField }) => table.fields.some(({ id }) => id === sourceField));
  return (
    <section className="erd-fields" aria-label="Foreign keys">
      <h3>Foreign keys</h3>
      <label className="draft-field">
        <span>Source field</span>
        <select aria-label="Source field" value={source?.id ?? ""} onChange={(event) => {
          setSource(event.target.value);
          setTarget("");
        }}>
          <option value="">Choose a field</option>
          {table.fields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
        </select>
      </label>
      <label className="draft-field">
        <span>Target key field</span>
        <select aria-label="Target key field" value={target?.id ?? ""} onChange={(event) => setTarget(event.target.value)} disabled={!source}>
          <option value="">Choose a key field</option>
          {targets.map((field) => <option key={field.id} value={field.id}>{field.qualifiedName}</option>)}
        </select>
      </label>
      {source && targets.length === 0 && <p className="empty-history">No compatible primary or unique key fields.</p>}
      <button className="draft-button erd-inline-action" type="button"
        disabled={!source || !target || document.foreignKeys.length >= erdLimits.foreignKeys}
        onClick={() => { if (source && target) { onAdd(source.id, target.id); setTarget(""); } }}>Add foreign key</button>
      {outgoing.length > 0 && <ul className="erd-relationships">
        {outgoing.map((edge) => {
          const sourceName = table.fields.find(({ id }) => id === edge.sourceField)?.name;
          const targetName = fields.find(({ id }) => id === edge.targetField)?.qualifiedName;
          return (
            <li key={edge.id}>
              <span>{sourceName} → {targetName}</span>
              <button className="draft-button erd-icon" type="button" aria-label={`Remove foreign key from ${sourceName} to ${targetName}`}
                onClick={() => onRemove(edge.id)}><Trash2 size={13} aria-hidden="true" /></button>
            </li>
          );
        })}
      </ul>}
    </section>
  );
}

function TableDetails({ table, document, onEdit, onDelete, onAddKey, onRemoveKey }: {
  table: ErdTable;
  document: ErdDocument;
  onEdit: (table: ErdTable) => void;
  onDelete: () => void;
  onAddKey: (sourceField: string, targetField: string) => void;
  onRemoveKey: (id: string) => void;
}) {
  function editField(next: ErdField) {
    onEdit({ ...table, fields: table.fields.map((field) => field.id === next.id ? next : field) });
  }
  return (
    <div className="inspector-content erd-details">
      <label className="draft-field erd-table-name">
        <span>Table name</span>
        <input aria-label="Table name" value={table.name} maxLength={maxDraftLabelLength}
          onChange={(event) => onEdit({ ...table, name: event.target.value })} />
      </label>
      <section className="erd-fields" aria-label="Fields">
        <div className="section-heading">
          <h3>Fields</h3>
          <button className="draft-button" type="button" disabled={table.fields.length >= erdLimits.fieldsPerTable}
            onClick={() => onEdit({ ...table, fields: [...table.fields, {
              id: crypto.randomUUID(), name: nextName("field", table.fields), type: "text", key: "none", nullable: true,
            }] })}><Plus size={14} aria-hidden="true" /> Add field</button>
        </div>
        {table.fields.map((field, index) => (
          <fieldset key={field.id} className="erd-field-form">
            <legend>Field {index + 1}</legend>
            <label className="draft-field">
              <span>Name</span>
              <input aria-label={`Field ${index + 1} name`} value={field.name} maxLength={maxDraftLabelLength}
                onChange={(event) => editField({ ...field, name: event.target.value })} />
            </label>
            <div className="erd-field-pair">
              <label className="draft-field">
                <span>Type</span>
                <select aria-label={`Field ${index + 1} type`} value={field.type}
                  onChange={(event) => editField({ ...field, type: event.target.value as ErdField["type"] })}>
                  {fieldTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <label className="draft-field">
                <span>Key</span>
                <select aria-label={`Field ${index + 1} key`} value={field.key}
                  onChange={(event) => {
                    const key = event.target.value as ErdField["key"];
                    editField({ ...field, key, nullable: key === "primary" ? false : field.nullable });
                  }}>
                  {fieldKeys.map((key) => <option key={key} value={key} disabled={key === "primary" && table.fields.some(
                    (entry) => entry.id !== field.id && entry.key === "primary")}>
                    {{ none: "None", primary: "Primary", unique: "Unique" }[key]}
                  </option>)}
                </select>
              </label>
            </div>
            <div className="erd-field-actions">
              <label><input type="checkbox" checked={field.nullable} disabled={field.key === "primary"}
                onChange={(event) => editField({ ...field, nullable: event.target.checked })} /> Nullable</label>
              <button className="draft-button erd-icon" type="button" aria-label={`Remove field ${field.name || index + 1}`}
                onClick={() => onEdit({ ...table, fields: table.fields.filter(({ id }) => id !== field.id) })}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          </fieldset>
        ))}
      </section>
      {table.fields.length > 0 && <ForeignKeyEditor key={table.id} table={table} document={document}
        onAdd={onAddKey} onRemove={onRemoveKey} />}
      <button className="draft-button draft-remove" type="button" onClick={onDelete}>
        <Trash2 size={15} aria-hidden="true" /> Remove table
      </button>
    </div>
  );
}

function ErdEditor({ initial, endpoint, scope, environment, active, onActivity, onLinkActivity, nodeId }: {
  initial: ModelVersion;
  endpoint: string;
  scope: { tenant: string; app: string };
  environment?: string;
  nodeId?: string;
  active: boolean;
  onActivity: (activity: EditorActivity) => void;
  onLinkActivity: (activity: EditorActivity) => void;
}) {
  const [document, setDocument] = useState(initial.document);
  const [selectedId, setSelected] = useState<string>();
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState<{ text: string; conflict: boolean }>();
  const [fitRequest, requestFit] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string>();
  const inspector = useRef<HTMLElement>(null);
  const flow = useReactFlow<TableNode>();
  const { viewport, reveal } = useGraphReveal();
  const catalog = useTablerIndex();
  const selected = document.tables.find(({ id }) => id === selectedId);
  const icons = useMemo(() => new Map(document.tables.map((table) => [table.id, table.iconId ??
    (catalog.index ? automaticTableIcon(catalog.index, table.name) : tableIconFallback)])), [document.tables, catalog.index]);
  const parsed = useMemo(() => parseErd(document), [document]);
  const dirty = JSON.stringify(parsed ?? document) !== JSON.stringify(saved.document);
  const activity = { dirty, saving };
  useEffect(() => { onActivity({ dirty, saving }); }, [onActivity, dirty, saving]);

  function tableHeights() {
    return new Map(flow.getNodes().flatMap(({ id, measured }) =>
      measured?.height ? [[id, measured.height] as const] : []));
  }

  function addTable() {
    if (document.tables.length >= erdLimits.tables) return;
    const point = placeNewTable(document.tables, tableHeights());
    const id = crypto.randomUUID();
    const table = { id, name: nextName("table", document.tables), ...point, fields: [] };
    setDocument((current) => ({ ...current, tables: [...current.tables, table] }));
    setSelected(id);
    requestFit((value) => value + 1);
  }

  function arrangeTables() {
    const heights = tableHeights();
    setDocument((current) => ({ ...current, tables: arrangeErdTables(current, heights) }));
    requestFit((value) => value + 1);
  }

  function importModel(model: SavedOntology) {
    const result = mergeOntology(document, model.document, tableHeights());
    if ("error" in result) return result.error;
    if (JSON.stringify(result.document) === JSON.stringify(document)) return "This model is already represented in the ERD.";
    setDocument(result.document);
    setSelected(result.added[0] ?? selectedId);
    setImportMessage(`Imported ${model.name} revision ${model.revision}. Review and save the ERD to keep it.`);
    requestFit((value) => value + 1);
  }

  function applyTables(tables: ErdTable[]) {
    const fields = new Map(tables.flatMap((table) => table.fields.map((field) => [field.id, field] as const)));
    const foreignKeys = document.foreignKeys.filter(({ sourceField, targetField }) =>
      canReference(fields.get(sourceField), fields.get(targetField)));
    const removed: ForeignKey[] = document.foreignKeys.filter((edge) => !foreignKeys.includes(edge));
    if (removed.length > 0) {
      const names = new Map(document.tables.flatMap((table) => table.fields.map((field) => [
        field.id, `${table.name}.${field.name}`,
      ] as const)));
      const affected = removed.map(({ sourceField, targetField }) => `${names.get(sourceField)} → ${names.get(targetField)}`);
      if (!window.confirm(`This edit removes these foreign keys:\n\n${affected.join("\n")}\n\nContinue?`)) return;
    }
    setDocument({ tables, foreignKeys });
  }

  function moveNodes(positions: ReadonlyMap<string, XYPosition>) {
    setDocument((current) => {
      const tables = current.tables.map((table) => {
        const position = positions.get(table.id);
        return !position || (position.x === table.x && position.y === table.y)
          ? table : { ...table, x: position.x, y: position.y };
      });
      return tables.every((table, index) => current.tables[index] === table) ? current : { ...current, tables };
    });
  }

  function selectTable(id: string) {
    setSelected(id);
    void reveal(id);
  }

  function chooseIcon(table: ErdTable, iconId?: string) {
    const { iconId: previous, ...rest } = table;
    if (previous === iconId) return;
    const next = iconId ? { ...rest, iconId } : rest;
    setDocument((current) => ({ ...current, tables: current.tables.map((item) => item.id === table.id ? next : item) }));
  }

  async function save() {
    if (!parsed || saving || issue?.conflict || (!dirty && saved.revision !== null)) return;
    setSaving(true);
    setIssue(undefined);
    try {
      setSaved(await erdRequest<SavedErd>(endpoint, erdPut({ expectedRevision: saved.revision, document: parsed })));
      setImportMessage(undefined);
    } catch (error) {
      setIssue({ text: erdError(error), conflict: error instanceof ErdRequestError && error.status === 409 });
    } finally {
      setSaving(false);
    }
  }

  async function reloadModel() {
    if (saving || (dirty && !window.confirm("Discard unsaved ERD edits and reload the saved model?"))) return;
    setSaving(true);
    try {
      const model = await erdRequest<SavedErd | null>(endpoint) ?? emptyModel;
      setSaved(model);
      setDocument(model.document);
      setImportMessage(undefined);
      setIssue(undefined);
    } catch (error) {
      setIssue({ text: erdError(error), conflict: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="workspace graph-shell erd-workspace" aria-label="Data model workspace">
        <div className="workspace-bar draft-toolbar">
          <Database size={17} aria-hidden="true" /><h2>Entity relationship diagram</h2>
          <span className="draft-status" role="status">
            {activity.saving ? "Saving…" : !parsed ? "Check table and field names" : activity.dirty
              ? "Unsaved ERD edits" : saved.revision === null ? "No saved ERD yet" : `Saved ERD revision ${saved.revision}`}
          </span>
          <div className="draft-actions">
            <button className="draft-button" type="button" disabled={saving || !parsed} onClick={() => setImporting(true)}>
              Import ontology
            </button>
            <button className="draft-button draft-primary" type="button" onClick={() => void save()}
              disabled={saving || !parsed || (!dirty && saved.revision !== null) || issue?.conflict}>
              <Save size={15} aria-hidden="true" /> Save ERD
            </button>
            <PublishControl key={environment} scope={{ ...scope, environment }} revision={saved.revision} active={active}
              blocked={saving || dirty || !!issue?.conflict || !parsed} />
          </div>
        </div>
      <div className="canvas">
        {importMessage && <p role="status" className="inspector-content">{importMessage}</p>}
        {issue && <div className="draft-alert" role="alert"><span>{issue.text}</span>
          {issue.conflict && <button className="draft-button" type="button" onClick={() => void reloadModel()}>Reload ERD</button>}
        </div>}
        <div className="erd-edit-canvas">
          <ErdCanvas document={document} icons={icons} viewport={viewport} selected={selectedId}
            onSelect={setSelected} onPlace={moveNodes} fitRequest={fitRequest} />
          <EditorDock groups={[{ id: "data", title: "Data", actions: [
            { id: "table", title: "Add table", disabled: document.tables.length >= erdLimits.tables, run: addTable },
            { id: "foreign-key", title: "Add foreign key",
              disabled: !document.tables.some((table) => table.fields.length) || document.foreignKeys.length >= erdLimits.foreignKeys,
              run: () => {
                if (!selected?.fields.length) setSelected(document.tables.find((table) => table.fields.length)?.id);
                requestAnimationFrame(() => inspector.current?.querySelector<HTMLElement>('select[aria-label="Source field"]')?.focus());
              } },
            { id: "arrange", title: "Arrange tables", disabled: document.tables.length < 2, run: arrangeTables },
          ] }]} />
        </div>
      </div>
      <aside ref={inspector} className="inspector erd-inspector" aria-label="Data model details">
        <div className="workspace-bar"><PanelRight size={17} aria-hidden="true" /><h2>Details</h2></div>
        <div className="inspector-body">
          {selected ? <>
            <div className="inspector-content">
              <div className="inspector-title" {...graphTone("database")}>
                <NodeIcon tone="database" icon={icons.get(selected.id)} />
                <div><p>Table</p><h3>{selected.name || "Untitled table"}</h3></div>
              </div>
              <div className="erd-icon-control">
                <TableIconControl key={selected.id} table={selected} icon={icons.get(selected.id) ?? tableIconFallback}
                  catalog={catalog} queryKey={JSON.stringify([scope.tenant, scope.app, selected.id])}
                  onChoose={(id) => chooseIcon(selected, id)} />
              </div>
              <GraphConnections rows={tableConnections(selected, document)} select={selectTable} />
            </div>
            <TableDetails table={selected} document={document}
            onEdit={(table) => applyTables(document.tables.map((item) => item.id === table.id ? table : item))}
            onDelete={() => applyTables(document.tables.filter(({ id }) => id !== selected.id))}
            onAddKey={(sourceField, targetField) => setDocument((current) => ({
              ...current, foreignKeys: [...current.foreignKeys, { id: crypto.randomUUID(), sourceField, targetField }],
            }))}
            onRemoveKey={(id) => setDocument((current) => ({
              ...current, foreignKeys: current.foreignKeys.filter((edge) => edge.id !== id),
            }))}
            />
          </> : <p className="inspector-content empty-history">Select a table to edit its fields and keys.</p>}
          <DataLinkPanel key={environment || ""} scope={scope} environment={environment} active={active} onActivity={onLinkActivity} nodeId={nodeId} />
        </div>
      </aside>
      {importing && active && <OntologyImport scope={scope} onImport={importModel} close={() => setImporting(false)} />}
    </section>
  );
}

export function DataView({ tenant, app, environment, active, onActivity, onLinkActivity, nodeId }: {
  tenant: string;
  app: string;
  environment?: string;
  nodeId?: string;
  active: boolean;
  onActivity: (activity: EditorActivity) => void;
  onLinkActivity: (activity: EditorActivity) => void;
}) {
  const endpoint = `/api/data-model?${new URLSearchParams({ tenant, app })}`;
  const [initial, setInitial] = useState<ModelVersion>();
  const [issue, setIssue] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    erdRequest<SavedErd | null>(endpoint, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setInitial(result ?? emptyModel);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setIssue(erdError(error));
    });
    return () => controller.abort();
  }, [endpoint, attempt]);

  function reload() {
    setIssue(undefined);
    setInitial(undefined);
    onActivity({ dirty: false, saving: false });
    onLinkActivity({ dirty: false, saving: false });
    setAttempt((value) => value + 1);
  }

  if (issue) return <section className="message">
    <div role="alert"><h2>Could not open the ERD</h2><p>{issue}</p></div>
    <button type="button" onClick={reload}>Try again</button>
  </section>;
  if (!initial) return <section className="message" role="status">Loading data model…</section>;
  return <ReactFlowProvider>
    <ErdEditor initial={initial} endpoint={endpoint} scope={{ tenant, app }} environment={environment} active={active}
      onActivity={onActivity} onLinkActivity={onLinkActivity} nodeId={nodeId} />
  </ReactFlowProvider>;
}
