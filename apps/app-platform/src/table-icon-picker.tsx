import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { GraphGlyph, NodeIcon } from "./graph-chrome";
import { prepareTablerIndex, searchTabler, tablerAssetRoot } from "./table-icon-search";
import type { TablerIconEntry, TablerIndex } from "./table-icon-search";

const sessionQueries = new Map<string, string>();
const pageSize = 36;
let pendingIndex: Promise<TablerIndex> | undefined;

export function useTablerIndex() {
  const [index, setIndex] = useState<TablerIndex>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    pendingIndex ??= fetch(`${tablerAssetRoot}index.json`).then((response) => {
      if (!response.ok) throw new Error("Icon catalog unavailable");
      return response.json() as Promise<TablerIconEntry[]>;
    }).then(prepareTablerIndex).catch((failure) => {
      pendingIndex = undefined;
      throw failure;
    });
    pendingIndex.then((value) => { if (active) setIndex(value); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);
  return { index, error, retry: () => { setError(false); setAttempt((value) => value + 1); } };
}

type CatalogState = ReturnType<typeof useTablerIndex>;
type IconControl = {
  subject: { name: string; iconId?: string };
  kind: "table" | "entity";
  icon: string;
  queryKey: string;
  catalog: CatalogState;
  onChoose: (id?: string) => void;
};

function IconDialog({ subject, kind, icon, queryKey, catalog, onChoose, close }: IconControl & { close: () => void }) {
  const [override, setOverride] = useState(() => sessionQueries.get(queryKey));
  const [page, setPage] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const query = override ?? subject.name;
  const results = useMemo(() => catalog.index ? searchTabler(catalog.index, query) : [], [catalog.index, query]);
  const visible = results.slice(page * pageSize, (page + 1) * pageSize);
  const pages = Math.ceil(results.length / pageSize);

  useEffect(() => {
    dialog.current?.showModal();
    search.current?.focus();
  }, []);

  function dismiss() {
    dialog.current?.close();
    close();
  }

  function choose(id?: string) {
    onChoose(id);
    dismiss();
  }

  return (
    <dialog ref={dialog} className="promotion-dialog icon-dialog" aria-labelledby="tabler-icon-title"
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); dismiss(); } }}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}>
      <div className="icon-dialog-header">
        <NodeIcon tone="database" icon={icon} />
        <div><h2 id="tabler-icon-title">Choose {kind} icon</h2><p>{subject.name}</p></div>
        <button className="draft-button palette-close" type="button" aria-label="Close icon picker" onClick={dismiss}><X size={16} aria-hidden="true" /></button>
      </div>
      <div className="palette-search icon-search">
        <Search size={16} aria-hidden="true" />
        <input ref={search} type="search" aria-label="Search Tabler icons" value={query} maxLength={100} onChange={(event) => {
          sessionQueries.set(queryKey, event.target.value);
          setOverride(event.target.value);
          setPage(0);
        }} />
      </div>
      <div className="draft-actions icon-options">
        {override !== undefined && <button className="draft-button" type="button" onClick={() => {
          sessionQueries.delete(queryKey); setOverride(undefined); setPage(0); search.current?.focus();
        }}>Use {kind} name</button>}
        <button className="draft-button" type="button" disabled={!subject.iconId} onClick={() => choose()}>Use automatic icon</button>
      </div>
      {catalog.error ? <p role="alert">The icon catalog could not load. <button className="draft-button" type="button" onClick={catalog.retry}>Retry</button></p>
        : !catalog.index ? <p role="status">Loading icons…</p>
        : visible.length === 0 ? <p role="status">No matching icons.</p>
        : <div className="icon-results" aria-label="Matching icons">
          {visible.map((id) => <button key={id} type="button" className="icon-result" aria-pressed={subject.iconId === id}
            onClick={() => choose(id)}><GraphGlyph id={id} /><span>{id}</span></button>)}
        </div>}
      {pages > 1 && <div className="draft-actions icon-options">
        <button className="draft-button" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
        <span role="status">{page + 1} of {pages}</span>
        <button className="draft-button" type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </dialog>
  );
}

export function IconPickerControl(props: IconControl) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={trigger} type="button" className="draft-button" aria-haspopup="dialog"
      onClick={() => setOpen(true)}>Choose icon</button>
    {open && <IconDialog {...props} close={() => { setOpen(false); trigger.current?.focus(); }} />}
  </>;
}
