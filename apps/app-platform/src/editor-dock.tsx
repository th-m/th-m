import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { FloatingDock } from "./aceternity/floating-dock";
import { graphTone, NodeIcon } from "./graph-chrome";
import type { GraphTone } from "./graph-chrome";

export type DockGroup = { id: GraphTone; title: string; actions: DockAction[] };
type DockAction = { id: string; title: string; disabled?: boolean; run: () => void; drag?: (event: DragEvent) => void };

export function EditorDock({ groups }: { groups: DockGroup[] }) {
  const [selected, setSelected] = useState<string>();
  const root = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const group = groups.find(({ id }) => id === selected);
  useEffect(() => {
    if (!selected) return;
    menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setSelected(undefined);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [selected]);

  function close() {
    setSelected(undefined);
    trigger.current?.focus({ preventScroll: true });
  }
  return <nav ref={root} className="editor-dock" aria-label="Edit tools" onKeyDown={(event) => {
    if (event.key === "Escape" && group) { event.stopPropagation(); close(); }
  }}>
    {group && <div ref={menu} className="editor-dock-menu" role="group" aria-label={group.title + " tools"} {...graphTone(group.id)}>
      <strong>{group.title}</strong>
      {group.actions.map((item) => <button type="button" key={item.id} disabled={item.disabled}
        draggable={!!item.drag && !item.disabled} onDragStart={item.drag} onClick={() => { item.run(); close(); }}>
        {item.title}
      </button>)}
    </div>}
    <FloatingDock items={groups.map(({ id, title }) => ({
      id, title, icon: <NodeIcon tone={id} />, appearance: graphTone(id),
    }))}
      selected={selected} onSelect={(id) => {
        trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setSelected((value) => value === id ? undefined : id);
      }} />
  </nav>;
}
