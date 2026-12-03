import { Shapes } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EditorTabs } from "../node-editors/ui";
import { emptyUi } from "../node-editors/apps/ui-document";
import type { UiDocument } from "../node-editors/apps/ui-document";
import { readDesignSystem, saveDesignSystem } from "./client";
import type { DesignSystemScope } from "./client";
import { DesignPanel, FlagBox, moveItem, OrderControls, SelectBox, TextBox } from "./controls";
import {
  componentActions, componentInputs, componentKinds, componentProps, directoryDesign, emptyDesignSystem,
  fontChoices, labels, parseDesignSystemDocument, records, synthesizeComponent, tokenKinds,
} from "./document";
import type { ComponentKind, DesignComponent, DesignLayout, DesignPort, DesignSystemDocument, DesignSystemRevision, DesignToken, TokenKind } from "./document";
import { ScreenPreview } from "./preview";
import "./style.css";

type DesignActivity = { dirty: boolean; saving: boolean };
type DesignEditorProps = { document: DesignSystemDocument; change: (next: DesignSystemDocument) => void };

const defaultTokenValue: Record<TokenKind, string> = { color: "#206ce1", spacing: "12", font: "system" };
const blankChoice = { value: "", label: "None" };
const sections = ["Tokens", "Components", "Layouts"] as const;

function comparableDocument(value: DesignSystemDocument) {
  return JSON.stringify(value, (_key, item: unknown) => records(item)
    ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right)))
    : item);
}

function DesignTokens({ document, change }: DesignEditorProps) {
  const [selectedId, select] = useState("");
  const current = document.tokens.find(({ id }) => id === selectedId) ?? document.tokens[0];
  const used = current && document.components.some(({ styles }) => Object.values(styles).includes(current.id));
  function update(patch: Partial<DesignToken>) {
    change({ ...document, tokens: document.tokens.map((token) => token === current ? { ...token, ...patch } : token) });
  }
  return <div className="design-editor-split">
    <DesignPanel title="Tokens">
      <ul className="design-list">{document.tokens.map((token) => <li key={token.id}>
        <button type="button" className="draft-button" aria-pressed={token === current} onClick={() => select(token.id)}>
          {token.kind === "color" && /^#[0-9a-f]{6}$/i.test(token.value) &&
            <span className="design-swatch" aria-hidden="true" style={{ backgroundColor: token.value }} />}
          {token.name} <small>{token.kind}</small>
        </button>
      </li>)}</ul>
      <button type="button" className="draft-button" disabled={document.tokens.length >= 48} onClick={() => {
        const token: DesignToken = { id: crypto.randomUUID(), name: "New token", kind: "color", value: defaultTokenValue.color };
        change({ ...document, tokens: [...document.tokens, token] });
        select(token.id);
      }}>Add token</button>
    </DesignPanel>
    <DesignPanel title={current?.name || "Token details"}>
      {current ? <>
        <TextBox label="Token name" value={current.name} change={(name) => update({ name })} />
        <SelectBox label="Token type" value={current.kind} choices={tokenKinds} disabled={!!used}
          change={(kind) => update({ kind: kind as TokenKind, value: defaultTokenValue[kind as TokenKind] })} />
        {current.kind === "font" ? <SelectBox label="Font family" value={current.value} choices={fontChoices}
          change={(value) => update({ value })} />
          : current.kind === "spacing" ? <TextBox label="Spacing in pixels" value={current.value} change={(value) => update({ value })} maxLength={2} />
            : <TextBox label="Color value" type="color" value={current.value} change={(value) => update({ value })} />}
        <button type="button" className="draft-button" disabled={!!used} onClick={() =>
          change({ ...document, tokens: document.tokens.filter((token) => token !== current) })}>Remove token</button>
        {used && <p className="design-muted">Remove this token from its components before changing its type or removing it.</p>}
      </> : <p className="design-muted">Add a token to share a color, font, or spacing value.</p>}
    </DesignPanel>
  </div>;
}

function LibraryPreview({ document, name, kind, refId }: {
  document: DesignSystemDocument; name: string; kind: "component" | "layout"; refId: string;
}) {
  const model: UiDocument = { ...emptyUi, name, placements: [{ type: kind, ref: refId, id: "library-preview" }] };
  return <ScreenPreview title={`${name} preview`} document={model} design={document} state="success" />;
}

function DesignComponents({ document, change }: DesignEditorProps) {
  const [selectedId, select] = useState("");
  const [newKind, setKind] = useState<ComponentKind>("Button");
  const current = document.components.find(({ id }) => id === selectedId) ?? document.components[0];
  function update(patch: Partial<DesignComponent>) {
    change({ ...document, components: document.components.map((component) => component === current ? { ...component, ...patch } : component) });
  }
  const used = current && document.layouts.some(({ slots }) => slots.some(({ componentId }) => componentId === current.id));
  return <>
    <div className="design-editor-split">
      <DesignPanel title="Shared components">
        <ul className="design-list">{document.components.map((component) => <li key={component.id}>
          <button type="button" className="draft-button" aria-pressed={component === current} onClick={() => select(component.id)}>
            {component.name} <small>{labels[component.kind]}</small>
          </button>
        </li>)}</ul>
        <div className="design-row">
          <SelectBox label="Component type" value={newKind}
            choices={componentKinds.map((value) => ({ value, label: labels[value] }))} change={(kind) => setKind(kind as ComponentKind)} />
          <button type="button" className="draft-button" disabled={document.components.length >= 36} onClick={() => {
            const component = synthesizeComponent(newKind, crypto.randomUUID());
            change({ ...document, components: [...document.components, component] });
            select(component.id);
          }}>Add component</button>
        </div>
      </DesignPanel>
      <DesignPanel title={current?.name || "Component details"}>
        {current ? <>
          <TextBox label="Component name" value={current.name} change={(name) => update({ name })} />
          {Object.entries(componentProps(current.kind)).map(([prop, type]) => type === "boolean"
            ? <FlagBox key={prop} label={prop} checked={current.props[prop] === true}
              change={(value) => update({ props: { ...current.props, [prop]: value } })} />
            : <TextBox key={prop} label={prop} value={String(current.props[prop] ?? "")} maxLength={400}
              change={(value) => update({ props: { ...current.props, [prop]: value } })} />)}
          {tokenKinds.map((kind) => <SelectBox key={kind} label={`${kind} token`} value={current.styles[kind] ?? ""}
            choices={[blankChoice, ...document.tokens.filter((token) => token.kind === kind).map(({ id, name }) => ({ value: id, label: name }))]}
            change={(value) => {
              const styles = { ...current.styles };
              if (value) styles[kind] = value;
              else delete styles[kind];
              update({ styles });
            }} />)}
          <button type="button" className="draft-button" disabled={!!used} onClick={() =>
            change({ ...document, components: document.components.filter((component) => component !== current) })}>Remove component</button>
          {used && <p className="design-muted">This component belongs to a reusable layout.</p>}
        </> : <p className="design-muted">Add a shared component to define its defaults and styles.</p>}
      </DesignPanel>
    </div>
    {current && <LibraryPreview document={document} name={current.name} refId={current.id} kind="component" />}
  </>;
}

function LayoutPorts({ current, components, change }: {
  current: DesignLayout;
  components: DesignComponent[];
  change: (ports: DesignPort[]) => void;
}) {
  const firstSlot = current.slots[0]?.id ?? "";
  const [selectedSlot, setSelectedSlot] = useState("");
  const [kind, setKind] = useState<DesignPort["kind"]>("input");
  const [chosenPort, setPort] = useState("");
  const [required, setRequired] = useState(false);
  const slotId = current.slots.some(({ id }) => id === selectedSlot) ? selectedSlot : firstSlot;
  const chosen = components.find(({ id }) => id === current.slots.find(({ id }) => id === slotId)?.componentId);
  const componentPorts = chosen ? (kind === "input" ? componentInputs(chosen.kind) : componentActions(chosen.kind)) : [];
  const available = componentPorts.filter((port) => !current.ports.some((item) =>
    item.slotId === slotId && item.kind === kind && item.port === port));
  const port = available.includes(chosenPort) ? chosenPort : available[0] ?? "";
  return <DesignPanel title="Layout inputs and actions">
    <ul className="design-composition">
      {current.ports.map((item) => <li key={item.id}>
        <TextBox label={`${item.kind} · ${item.port}`} value={item.name}
          change={(name) => change(current.ports.map((port) => port === item ? { ...port, name } : port))} />
        <FlagBox label="Required" checked={item.required}
          change={(value) => change(current.ports.map((port) => port === item ? { ...port, required: value } : port))} />
        <button type="button" className="draft-button" aria-label={`Remove ${item.name}`}
          onClick={() => change(current.ports.filter((port) => port !== item))}>Remove</button>
      </li>)}
    </ul>
    {firstSlot && <>
      <div className="design-row">
        <SelectBox label="Layout slot" value={slotId}
          choices={current.slots.map(({ id, componentId }, index) => ({
            value: id, label: `${index + 1}. ${components.find((component) => component.id === componentId)?.name ?? "Missing component"}`,
          }))} change={setSelectedSlot} />
        <SelectBox label="Port type" value={kind} choices={["input", "action"]} change={(value) => setKind(value as DesignPort["kind"])} />
        <SelectBox label="Property or event" value={port} choices={available.length ? available : [blankChoice]} change={setPort} />
      </div>
      <div className="design-row">
        <FlagBox label="Require a module binding" checked={required} change={setRequired} />
        <button type="button" className="draft-button" disabled={!port || current.ports.length >= 32} onClick={() =>
          change([...current.ports, { id: crypto.randomUUID(), name: `${chosen?.name} · ${port}`, slotId, kind, port, required }])
        }>Expose port</button>
      </div>
    </>}
  </DesignPanel>;
}

function DesignLayouts({ document, change }: DesignEditorProps) {
  const [selectedId, select] = useState("");
  const [componentId, chooseComponent] = useState("");
  const current = document.layouts.find(({ id }) => id === selectedId) ?? document.layouts[0];
  const candidate = document.components.some(({ id }) => id === componentId) ? componentId : document.components[0]?.id ?? "";
  const update = (patch: Partial<DesignLayout>) => change({
    ...document, layouts: document.layouts.map((layout) => layout === current ? { ...layout, ...patch } : layout),
  });
  return <>
    <div className="design-editor-split">
      <DesignPanel title="Reusable layouts">
        <ul className="design-list">{document.layouts.map((layout) => <li key={layout.id}>
          <button type="button" className="draft-button" aria-pressed={layout === current}
            onClick={() => select(layout.id)}>{layout.name} <small>{layout.slots.length} components</small></button>
        </li>)}</ul>
        <button type="button" className="draft-button" disabled={document.layouts.length >= 18} onClick={() => {
          const layout: DesignLayout = { id: crypto.randomUUID(), name: "New layout", direction: "stack", slots: [], ports: [] };
          change({ ...document, layouts: [...document.layouts, layout] });
          select(layout.id);
        }}>Add layout</button>
      </DesignPanel>
      <DesignPanel title={current?.name || "Layout details"}>
        {current ? <>
          <TextBox label="Layout name" value={current.name} change={(name) => update({ name })} />
          <SelectBox label="Arrangement" value={current.direction} choices={["stack", "columns"]}
            change={(direction) => update({ direction: direction as DesignLayout["direction"] })} />
          <ol className={`design-composition ${current.direction === "columns" ? "design-columns" : ""}`}>
            {current.slots.map((slot, index) => {
              const name = document.components.find(({ id }) => id === slot.componentId)?.name ?? "Missing component";
              return <li key={slot.id}><strong>{name}</strong>
                <OrderControls label={name} index={index} count={current.slots.length}
                  move={(amount) => update({ slots: moveItem(current.slots, index, amount) })}
                  remove={() => update({ slots: current.slots.filter(({ id }) => id !== slot.id),
                    ports: current.ports.filter(({ slotId }) => slotId !== slot.id) })} />
              </li>;
            })}
          </ol>
          <div className="design-row">
            <SelectBox label="Shared component" value={candidate} choices={document.components.length
              ? document.components.map(({ id, name }) => ({ value: id, label: name })) : [blankChoice]} change={chooseComponent} />
            <button type="button" className="draft-button" disabled={!candidate || current.slots.length >= 24}
              onClick={() => update({ slots: [...current.slots, { id: crypto.randomUUID(), componentId: candidate }] })}>Insert</button>
          </div>
          <button type="button" className="draft-button" onClick={() =>
            change({ ...document, layouts: document.layouts.filter((layout) => layout !== current) })}>Remove layout</button>
        </> : <p className="design-muted">Add a layout to arrange components and expose their inputs or actions.</p>}
      </DesignPanel>
    </div>
    {current && <>
      <LayoutPorts key={current.id} current={current} components={document.components} change={(ports) => update({ ports })} />
      <LibraryPreview document={document} name={current.name} refId={current.id} kind="layout" />
    </>}
  </>;
}

function DesignSystemWorkspace({ tenant, project, onActivity }: DesignSystemScope & { onActivity?: (activity: DesignActivity) => void }) {
  const [saved, setSaved] = useState<DesignSystemRevision | null>(null);
  const [document, setDocument] = useState(emptyDesignSystem);
  const [history, setHistory] = useState<number[]>([]);
  const [historical, setHistorical] = useState<DesignSystemRevision | null>(null);
  const [view, setView] = useState<string>(sections[0]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState<string>();
  const [reload, setReload] = useState(0);
  const historicalRequest = useRef<AbortController | undefined>(undefined);
  const dirty = comparableDocument(document) !== comparableDocument(saved?.document ?? emptyDesignSystem);
  const valid = parseDesignSystemDocument(document);
  useEffect(() => { onActivity?.({ dirty, saving }); }, [dirty, onActivity, saving]);
  useEffect(() => {
    const action = new AbortController();
    readDesignSystem({ tenant, project }, undefined, action.signal).then((result) => {
      if (action.signal.aborted) return;
      setSaved(result.current);
      setDocument(result.current?.document ?? emptyDesignSystem);
      setHistory(result.revisions);
      setHistorical(null);
      setIssue(undefined);
    }).catch((error: unknown) => {
      if (!action.signal.aborted) setIssue(error instanceof Error ? error.message : "Design System could not be loaded.");
    }).finally(() => { if (!action.signal.aborted) setLoading(false); });
    return () => action.abort();
  }, [tenant, project, reload]);
  useEffect(() => () => { historicalRequest.current?.abort(); }, [tenant, project, reload]);

  async function save() {
    if (!valid || !dirty || saving) return;
    setSaving(true);
    setIssue(undefined);
    try {
      const result = await saveDesignSystem({ tenant, project }, { document: valid, expectedRevision: saved?.revision ?? null });
      setSaved(result);
      setHistory((previous) => Array.from(new Set([result.revision, ...previous])));
    } catch (error) {
      setIssue(error instanceof Error ? error.message : "Design System could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function showRevision(value: string) {
    historicalRequest.current?.abort();
    if (!value) { setHistorical(null); return; }
    const request = new AbortController();
    historicalRequest.current = request;
    try {
      const { current } = await readDesignSystem({ tenant, project }, Number(value), request.signal);
      if (!request.signal.aborted) setHistorical(current);
    } catch (error) {
      if (!request.signal.aborted) setIssue(error instanceof Error ? error.message : "Revision could not be loaded.");
    }
  }

  const labelsByRevision = [...history].sort((left, right) => right - left)
    .map((revision) => ({ value: String(revision), label: `Revision ${revision}` }));
  const content = { document, change: setDocument };
  return <section className="workspace design-system" aria-label="Design System workspace">
    <header className="workspace-bar">
      <Shapes size={18} aria-hidden="true" /><h2>Design System</h2>
      <div className="draft-actions">
        <span className="design-muted">{saving ? "Saving…" : dirty ? "Unsaved edits" : saved ? `Revision ${saved.revision}` : "No saved revisions"}</span>
        <button type="button" className="draft-button" disabled={!dirty || !valid || loading || saving || !!historical}
          onClick={() => { void save(); }}>Save revision</button>
      </div>
    </header>
    <div className="design-content">
      {issue && <div className="design-notice" role="alert">
        <p>{issue}</p>
        <button type="button" className="draft-button" disabled={saving} onClick={() => {
          if (dirty && !confirm("Discard your unsaved changes and load the latest revision?")) return;
          setLoading(true);
          setReload((previous) => previous + 1);
        }}>Load latest revision</button>
      </div>}
      {!valid && <p className="design-notice" role="alert">Check blank labels, token values, or invalid references before saving.</p>}
      {loading ? <p role="status">Loading Design System…</p> : <>
        <div className="design-toolbar">
          <EditorTabs tabs={sections} active={view} onChange={setView} label="Design System sections" />
          {history.length > 0 && <SelectBox label="View revision" value={historical ? String(historical.revision) : ""}
            choices={[{ value: "", label: "Working draft" }, ...labelsByRevision]} change={(value) => { void showRevision(value); }} />}
          {!saved && !dirty && <button type="button" className="draft-button" onClick={() => {
            setDocument(directoryDesign);
            setView("Layouts");
          }}>Load Customer Directory sample</button>}
        </div>
        {historical ? <DesignPanel title={`Revision ${historical.revision}`}>
          <p className="design-muted">{historical.document.tokens.length} tokens · {historical.document.components.length} components · {historical.document.layouts.length} layouts</p>
          {historical.document.layouts.map((layout) => <LibraryPreview key={layout.id} document={historical.document}
            name={layout.name} kind="layout" refId={layout.id} />)}
        </DesignPanel> : view === "Tokens" ? <DesignTokens {...content} /> : view === "Components"
          ? <DesignComponents {...content} /> : <DesignLayouts {...content} />}
      </>}
    </div>
  </section>;
}

export function DesignSystemView(props: DesignSystemScope & { onActivity?: (activity: DesignActivity) => void }) {
  return <DesignSystemWorkspace {...props} key={`${props.tenant}:${props.project}`} />;
}
