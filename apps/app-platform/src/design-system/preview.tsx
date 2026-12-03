import { useMemo } from "react";
import type { DesignSystemDocument } from "./document";
import { resolveUi } from "../node-editors/apps/ui-document";
import type { Binding, HttpModule, PreviewDocument, PreviewState, ResolvedItem, UiDocument, UiModule } from "../node-editors/apps/ui-document";

export const fixtureStates = ["success", "loading", "empty", "error"] as const;

function runPreview() {
  const root = document.getElementById("preview-root")!;
  const status = document.getElementById("fixture-status")!;
  const design: PreviewDocument = JSON.parse(document.getElementById("preview-model")!.textContent ?? "{}");
  const modules = new Map(design.modules.map((module) => [module.id, module]));
  const localStore = new Map<string, string | boolean>();
  const databases = new Map<string, string | boolean>();
  const refreshers: (() => void)[] = [];
  const results = new Map<string, { status: PreviewState; rows: { name: string; team: string }[]; message: string }>();
  const fixtureRows = [
    { name: "Amir Blake", team: "North America" },
    { name: "Drew Santos", team: "Customer Experience" },
    { name: "Kai Young", team: "Product Operations" },
  ];
  const labels = { success: "Success", loading: "Loading…", empty: "No results", error: "Fixture request failed" };
  const fonts = { system: "system-ui, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, monospace" };
  const tokens = new Map(design.tokens.map((token) => [token.id, token]));
  const work = new Map<string, number>();
  const hasFixture = (module: HttpModule) => design.httpFixtures && Object.hasOwn(design.httpFixtures, module.id) &&
    design.httpFixtures[module.id] === "directory";

  function storage(module: Exclude<UiModule, HttpModule>) {
    return module.kind === "localStorage" ? localStore : databases;
  }

  function stateFor(module: HttpModule, state: PreviewState): { status: PreviewState; rows: typeof fixtureRows; message: string } {
    const source = module.source ? modules.get(module.source) : undefined;
    const query = source && source.kind !== "http" ? String(storage(source).get(source.storageKey) ?? "").trim().toLowerCase() : "";
    const rows = state === "success" ? fixtureRows.filter((row) => row.name.toLowerCase().includes(query)) : [];
    const outcome = state === "success" && rows.length === 0 ? "empty" : state;
    return { status: outcome, rows, message: labels[outcome] };
  }

  for (const module of design.modules) {
    if (module.kind === "http") continue;
    const store = storage(module);
    if (!store.has(module.storageKey)) store.set(module.storageKey, module.initial);
  }
  for (const module of design.modules) {
    if (module.kind === "http") results.set(module.id, hasFixture(module) ? stateFor(module, design.state) :
      { status: "error", rows: [], message: "No verified response fixture" });
  }

  function refresh(message?: string) {
    if (message) status.textContent = message;
    for (const update of refreshers) update();
  }

  function apply(binding: Binding | undefined, value: string | boolean) {
    const module = binding && modules.get(binding.module);
    if (!module || !binding) return;
    if (module.kind === "http") {
      if (!hasFixture(module)) {
        results.set(module.id, { status: "error", rows: [], message: "No verified response fixture" });
        refresh("No verified response fixture");
        return;
      }
      clearTimeout(work.get(module.id));
      results.set(module.id, stateFor(module, "loading"));
      refresh(labels.loading);
      if (design.state !== "loading") work.set(module.id, window.setTimeout(() => {
        const result = stateFor(module, design.state);
        results.set(module.id, result);
        refresh(result.message);
      }, 220));
      return;
    }
    const store = storage(module);
    if (binding.member === "clear") store.delete(module.storageKey);
    else store.set(module.storageKey, typeof module.initial === "boolean" ? Boolean(value) : String(value));
    refresh(`${module.kind} fixture updated`);
  }

  function valueOf(binding: Binding | undefined) {
    const module = binding && modules.get(binding.module);
    if (!module || !binding) return;
    if (module.kind !== "http") return storage(module).get(module.storageKey) ??
      (typeof module.initial === "boolean" ? false : "");
    const result = results.get(module.id);
    if (binding.member === "rows") return result?.rows;
    return binding.member === "status" ? result?.status : result?.message;
  }

  function create(item: ResolvedItem) {
    const { component } = item;
    const bindings = design.bindings.filter(({ placement, slot }) => placement === item.placement && slot === item.slot);
    const prop = (name: string) => valueOf(bindings.find(({ kind, port }) => kind === "input" && port === name)) ?? component.props[name];
    const action = (name: string, value: string | boolean) => apply(bindings.find(({ kind, port }) => kind === "action" && port === name), value);
    const text = (name: string, fallback = "") => {
      const value = prop(name);
      return typeof value === "string" ? value : fallback;
    };
    const block = document.createElement("div");
    block.className = "screen-control " + component.kind.toLowerCase();
    const color = tokens.get(component.styles.color ?? "")?.value;
    const spacing = tokens.get(component.styles.spacing ?? "")?.value;
    const font = tokens.get(component.styles.font ?? "")?.value;
    if (color && /^#[0-9a-f]{6}$/i.test(color)) block.style.setProperty("--control-color", color);
    if (spacing && /^(?:0|[1-9]\d?)$/.test(spacing)) block.style.setProperty("--control-gap", `${spacing}px`);
    if (font && Object.hasOwn(fonts, font)) block.style.fontFamily = fonts[font as keyof typeof fonts];
    if (component.kind === "Input" || component.kind === "Checkbox") {
      const label = document.createElement("label");
      const caption = document.createElement("span");
      const input = document.createElement("input");
      input.type = component.kind === "Checkbox" ? "checkbox" : "text";
      label.append(caption, input);
      block.append(label);
      input.addEventListener("input", () => {
        if (input.type === "text") action("input", input.value);
      });
      input.addEventListener("change", () => {
        if (input.type === "checkbox") action("change", input.checked);
      });
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && input.type === "text") action("enter", input.value);
      });
      refreshers.push(() => {
        caption.textContent = text("label", component.name);
        if (input.type === "text") {
          input.placeholder = text("placeholder");
          if (bindings.some(({ kind, port }) => kind === "input" && port === "value") && input.value !== text("value")) input.value = text("value");
        } else if (bindings.some(({ kind, port }) => kind === "input" && port === "checked")) input.checked = prop("checked") === true;
      });
      if (input.type === "checkbox") input.checked = prop("checked") === true;
      else input.value = text("value");
    } else if (component.kind === "Button") {
      const button = document.createElement("button");
      button.type = "button";
      button.addEventListener("click", () => action("click", true));
      block.append(button);
      refreshers.push(() => { button.textContent = text("label", component.name); });
    } else if (component.kind === "Table") {
      const table = document.createElement("table");
      const caption = table.createCaption();
      const head = table.createTHead().insertRow();
      for (const label of ["Name", "Team"]) {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        head.append(th);
      }
      const body = table.createTBody();
      const note = document.createElement("p");
      note.className = "table-note";
      block.append(table, note);
      refreshers.push(() => {
        caption.textContent = text("label", component.name);
        const rows = prop("rows");
        body.replaceChildren();
        note.textContent = Array.isArray(rows) && rows.length ? "" : "No rows to show.";
        if (Array.isArray(rows)) for (const row of rows) {
          const tr = body.insertRow();
          tr.insertCell().textContent = row.name;
          tr.insertCell().textContent = row.team;
        }
      });
    } else {
      const content = document.createElement(component.kind === "Heading" ? "h1" : "p");
      block.append(content);
      refreshers.push(() => { content.textContent = text("text", component.name); });
    }
    return block;
  }

  for (const group of design.groups) {
    const element = document.createElement("section");
    element.className = group.direction === "columns" ? "preview-columns" : "preview-stack";
    element.setAttribute("aria-label", group.name);
    for (const item of group.items) element.append(create(item));
    root.append(element);
  }
  if (!design.groups.length) {
    const empty = document.createElement("p");
    empty.className = "table-note";
    empty.textContent = "Insert a component or layout to start the screen.";
    root.append(empty);
  }
  const httpModules = design.modules.filter((module): module is HttpModule => module.kind === "http");
  refresh(httpModules.length ? httpModules.some(hasFixture) ? labels[design.state] : "No verified response fixture" : "Preview ready");
}

const previewCss = `
  *{box-sizing:border-box}
  body{margin:0;padding:20px;color:#17213a;background:#f7f9fe;font:14px/1.5 system-ui,sans-serif}
  #fixture-status{background:#e8eefb;color:#344663;border-radius:100px;padding:4px 9px;font-size:12px;display:inline-block}
  #preview-root,.preview-stack,.preview-columns{display:grid;gap:13px}
  #preview-root{margin-top:14px}
  .preview-columns{grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr))}
  .screen-control{color:var(--control-color, inherit);min-width:0}
  .screen-control h1,.screen-control p{margin:0;overflow-wrap:anywhere}
  .screen-control h1{font-size:23px;letter-spacing:-.025em}
  label{display:grid;gap:4px}
  input[type=text]{display:block;padding:var(--control-gap,8px);border:1px solid #adb9cc;border-radius:5px;width:100%}
  .checkbox label{display:flex;gap:9px;align-items:center;flex-direction:row-reverse;justify-content:flex-end}
  button{padding:var(--control-gap,9px) 16px;border:0;border-radius:6px;background:var(--control-color,#285bc5);color:#fff;cursor:pointer;font:inherit;font-weight:650}
  button:focus-visible,input:focus-visible{outline:2px solid #4b66ab;outline-offset:2px}
  table{width:100%;border-collapse:collapse}
  caption{text-align:left;font-weight:650;margin-bottom:3px}
  th,td{text-align:left;border-bottom:1px solid #d9e0ec;padding:7px;overflow-wrap:anywhere}
  .table-note{color:#51627f;padding:4px 0}
`;

export function previewSource(design: PreviewDocument) {
  const model = JSON.stringify(design).replace(/[<>&\u2028\u2029]/gu, (character) =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const csp = "default-src 'none'; script-src 'nonce-app-platform-preview'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="${csp}"><title>Screen preview</title><style>${previewCss}</style>
    </head><body><span id="fixture-status" role="status"></span><main id="preview-root"></main>
    <script type="application/json" id="preview-model">${model}</script>
    <script nonce="app-platform-preview">(${runPreview.toString()})();</script></body></html>`;
}

export function ScreenPreview({ title, document, design, state, httpFixtures }: {
  title: string;
  document: UiDocument;
  design: DesignSystemDocument;
  state: PreviewState;
  httpFixtures?: PreviewDocument["httpFixtures"];
}) {
  const srcDoc = useMemo(() => {
    const { groups, activeBindings } = resolveUi(document, design);
    return previewSource({ name: document.name, groups, tokens: design.tokens, bindings: activeBindings, modules: document.modules, state, httpFixtures });
  }, [document, design, state, httpFixtures]);
  return <iframe className="design-preview-frame" title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={srcDoc} />;
}
