import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { yaml } from "@codemirror/lang-yaml";
import { defaultHighlightStyle, foldGutter, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { lintGutter, linter } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { RelationDiagram } from "../ui";
import { externalTemplateSync, syncTemplateBody } from "./template-code-state";
import { inspectTemplate } from "./template-data";
import type { TemplateDecl } from "./template-data";

const theme = EditorView.theme({
  "&": { backgroundColor: "#111b28", color: "#d8e8f7", fontSize: "0.82rem" },
  ".cm-content": { caretColor: "#e9f4ff", minHeight: "18rem" },
  ".cm-gutters": { backgroundColor: "#142236", color: "#9db3cb", border: "none" },
  ".cm-activeLine": { backgroundColor: "#1a2a3f" },
  ".cm-selectionBackground": { backgroundColor: "#254e72 !important" },
  ".cm-scroller": { maxHeight: "32rem", overflow: "auto", fontFamily: "ui-monospace, monospace" },
}, { dark: true });

function TemplateCode({ body, onChange, jump, visible }: {
  body: string; onChange?: (body: string) => void; jump?: { line: number }; visible: boolean;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const editor = useRef<EditorView | null>(null);
  const appliedJump = useRef<{ line: number } | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const editable = Boolean(onChange);

  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: bodyRef.current,
        extensions: [
          theme, yaml(), history(), lineNumbers(), foldGutter(), indentOnInput(), highlightActiveLine(),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ "aria-label": "CloudFormation template source", spellcheck: "false" }),
          EditorState.readOnly.of(!editable),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          lintGutter(),
          linter((view) => inspectTemplate(view.state.doc.toString()).diagnostics.map((item) => ({
            from: Math.min(view.state.doc.length, item.offset),
            to: Math.min(view.state.doc.length, item.offset + 1),
            severity: item.severity,
            message: item.message,
          }))),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && update.transactions.some(item => item.annotation(externalTemplateSync) !== true)) {
              onChangeRef.current?.(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    editor.current = view;
    appliedJump.current = null;
    return () => { editor.current = null; view.destroy(); };
  }, [editable]);

  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    const transaction = syncTemplateBody(view.state, body);
    if (transaction) view.dispatch(transaction);
  }, [body, editable]);

  useEffect(() => {
    const view = editor.current;
    if (!view || !visible) return;
    view.requestMeasure();
  }, [visible, editable]);

  useEffect(() => {
    const view = editor.current;
    if (!view || !visible || !jump || appliedJump.current === jump || jump.line > view.state.doc.lines) return;
    appliedJump.current = jump;
    view.dispatch({ selection: { anchor: view.state.doc.line(jump.line).from }, scrollIntoView: true });
  }, [jump, editable, visible]);

  return <div className="runtime-code" ref={host} />;
}

function Definitions({ title, items, jump }: { title: string; items: TemplateDecl[]; jump: (line: number) => void }) {
  if (!items.length) return null;
  return <details className="runtime-definitions">
    <summary>{title} · {items.length}</summary>
    <ul>{items.map((item) => <li key={item.id}>
      <button type="button" className="draft-button" onClick={() => jump(item.line)}>{item.id}</button>
      {item.type && <small>{item.type}</small>}
    </li>)}</ul>
  </details>;
}

export function TemplateEditor({ body, onChange, resource, view, visible, openCode }: {
  body?: string; onChange?: (body: string) => void; resource?: string;
  view: "Resources" | "Template"; visible: boolean; openCode: () => void;
}) {
  const [target, setTarget] = useState<string>();
  const [selectedLine, setSelectedLine] = useState<{ line: number }>();
  const deferredBody = useDeferredValue(body);
  const parsed = useMemo(() => inspectTemplate(deferredBody ?? ""), [deferredBody]);
  const current = parsed.resources.find(item => item.id === (target ?? resource));
  const diagnostics = parsed.diagnostics;
  const resourceLine = parsed.resources.find(item => item.id === resource)?.line;
  const defaultLine = useMemo(() => resourceLine ? { line: resourceLine } : undefined, [resourceLine]);
  const jump = (line: number) => { setSelectedLine({ line }); openCode(); };

  if (body === undefined) return <p className="node-editor-empty">Choose a CloudFormation stack to open its template.</p>;

  return <section className="runtime-template" aria-label="CloudFormation workspace">
    {view === "Resources" && <>
      {!parsed.resources.length && <p className="node-editor-empty">The saved template has no resources to show here.</p>}
      {parsed.resources.length > 0 && <RelationDiagram label="CloudFormation resource dependencies"
        nodes={parsed.resources.map(item => ({ id: item.id, label: item.id, detail: item.type }))}
        edges={parsed.edges} selected={current?.id} onSelect={setTarget} />}
      {current && <div className="runtime-detail">
        <strong>{current.id}</strong><small>{current.type}</small>
        <button type="button" className="draft-button" onClick={() => jump(current.line)}>Open definition</button>
      </div>}
    </>}
    <div className="runtime-template-source" hidden={view !== "Template"}>
      {resource && <p className="runtime-caption">Linked resource <strong>{resource}</strong></p>}
      {!body && !onChange ? <p className="node-editor-empty">This stack has no saved template to display.</p>
        : <TemplateCode body={body} onChange={onChange} jump={selectedLine ?? defaultLine} visible={visible && view === "Template"} />}
      <Definitions title="Resources" items={parsed.resources} jump={jump} />
    </div>
    <Definitions title="Parameters" items={parsed.parameters} jump={jump} />
    <Definitions title="Outputs" items={parsed.outputs} jump={jump} />
    {diagnostics.length > 0 && <section className="runtime-diagnostics" aria-label="Template diagnostics">
      <h3>Template diagnostics</h3>
      <ul>{diagnostics.map((item, index) => <li key={index}>
        <button type="button" className="draft-button" onClick={() => jump(item.line)}>Line {item.line}</button>
        <span>{item.severity === "error" ? "Error" : "Warning"} · {item.message}</span>
      </li>)}</ul>
    </section>}
  </section>;
}
