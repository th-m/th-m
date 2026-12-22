import { ArrowLeft, AudioLines, BookOpen, Brain, ChevronRight, ChevronsDown, ChevronsUp,
  Drum, FolderOpen, Grid2X2, Guitar, Headphones, ListMusic, MicVocal, Music2, Piano, Repeat2, X } from "lucide-react";
import { type PointerEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LessonControls } from "./GuidedPractice";
import type { Practice } from "./usePractice";

export type Tool = "Listen" | "Rhythm" | "Tabs" | "Shapes" | "Resources";
const tools = [
  ["Listen", "Listen", Headphones], ["Rhythm", "Rhythm", AudioLines],
  ["Tabs", "Tabs", ListMusic], ["Shapes", "Chord Shapes", Grid2X2],
  ["Resources", "Song resources", FolderOpen],
] as const;

type Level = "closed" | "quick" | "full";

// Keep one mounted reader, audio engine and video when rotating the device.
export function useMobilePractice(root: RefObject<HTMLDivElement | null>) {
  const [mobile, setMobile] = useState(false);
  const [level, setLevel] = useState<Level>("closed");
  const [detail, setDetail] = useState<Tool>();
  const expanded = level === "full";
  const open = level !== "closed";

  useEffect(() => {
    const media = window.matchMedia("(max-width:980px), (max-height:640px)");
    const sync = () => {
      setMobile(media.matches);
      setLevel("closed");
      setDetail(undefined);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    if (!mobile) return;
    const page = root.current!;
    const controls = page.querySelector<HTMLElement>(".sb-controls")!;
    const dock = page.querySelector<HTMLElement>(".sb-dock")!;
    const body = page.querySelector<HTMLElement>(".sb-tool-body")!;
    const measure = () => {
      page.style.setProperty("--sb-controls-h", controls.offsetHeight + "px");
      page.style.setProperty("--sb-player-height", dock.offsetHeight + "px");
      page.style.setProperty("--sb-console-top", Math.max(0, controls.getBoundingClientRect().bottom) + "px");
      body.toggleAttribute("data-fits", body.clientHeight >= body.scrollHeight);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(controls);
    resize.observe(dock, { box: "border-box" });
    resize.observe(body);
    measure();
    if (open) window.addEventListener("scroll", measure, { passive: true });
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", measure);
      page.style.removeProperty("--sb-controls-h");
      page.style.removeProperty("--sb-console-top");
      page.style.removeProperty("--sb-player-height");
    };
  }, [mobile, open, root]);

  function show(next: Level, tool?: Tool) {
    setLevel(next);
    setDetail(tool);
    if (!mobile) return;
    const selector = next === "closed" ? ".sb-drawer-trigger" : tool ? ".sb-back"
      : detail ? '.sb-tool-grid [aria-controls="sb-tool-' + detail + '"]' : ".sb-resize";
    requestAnimationFrame(() => {
      const page = root.current;
      const body = page?.querySelector<HTMLElement>(".sb-tool-body");
      if (body) {
        body.scrollTop = 0;
        // On short screens the palette can fill the entire visible area.
        const panel = tool && body.querySelector("#sb-tool-" + tool);
        if (panel) body.scrollTop = panel.getBoundingClientRect().top - body.getBoundingClientRect().top;
      }
      page?.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
    });
  }

  return { mobile, expanded, open, detail, show };
}

export function AudioParts({ player }: { player: Practice }) {
  const song = player.source === "Melody" || player.source === "Rhythm";
  return <div className="sb-mix" role="group" aria-label="Audio parts">
    <button type="button" aria-label="Chord audio" title="Chord audio" disabled={!song}
      aria-pressed={song && player.chordsOn} onClick={player.toggleChords}><Guitar /></button>
    <button type="button" aria-label="Melody audio" title="Melody audio" disabled={player.source !== "Melody"}
      aria-pressed={player.source === "Melody" && player.melodyOn} onClick={player.toggleMelody}><Piano /></button>
  </div>;
}

export function ViewIcon({ score }: { score: boolean }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {score ? <>
      <path d="M2 6h9M2 10h8M2 14h6M2 18h4M12 17V6l9-2v11M12 9l9-2"/>
      <g fill="currentColor" stroke="none"><ellipse cx="9.5" cy="17.5" rx="2.65" ry="2"/><ellipse cx="18.5" cy="15.5" rx="2.65" ry="2"/></g>
    </> : <>
      <path d="M3 4h18M3 10h18M3 16h18M3 21h18M3 4v17M9 4v17M15 4v17M21 4v17"/>
      <g fill="currentColor" stroke="none"><circle cx="9" cy="7" r="2.4"/><circle cx="15" cy="13" r="2.4"/><circle cx="21" cy="7" r="2.4"/></g>
    </>}
  </svg>;
}

export function useDrawerSwipe(expanded: boolean, resize: () => void, close: () => void) {
  const eatClick = useRef(false);
  const drag = useRef<{ id: number; y: number; start: number; height: number; panel: HTMLElement; grip: boolean } | null>(null);
  function begin(e: PointerEvent<HTMLElement>) {
    eatClick.current = false;
    const target = e.target as Element;
    if (e.button !== 0 || !e.isPrimary || target.closest(".sb-tool-head button,.sb-speed-panel")) return;
    // Keep native scrolling and selection in scores, tabs and longer panels.
    if (!target.closest(".sb-tool-head") && (expanded || !target.closest(".sb-tool-body[data-fits]"))) return;
    const panel = e.currentTarget;
    drag.current = { id: e.pointerId, y: e.clientY, start: e.timeStamp, height: panel.offsetHeight,
      panel, grip: target.classList.contains("sb-grip") };
    (target.closest("button") ?? panel).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || Math.abs(d.y - e.clientY) < 6) return;
    d.panel.style.height = Math.max(72, d.height + d.y - e.clientY) + "px";
    d.panel.dataset.dragging = "true";
    eatClick.current = true;
  }
  function finish(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    d.panel.style.removeProperty("height");
    delete d.panel.dataset.dragging;
    if (e.type !== "pointerup") return;
    const delta = d.y - e.clientY;
    const distance = e.timeStamp - d.start < 285 ? 20 : 36;
    if (delta > distance && !expanded) resize();
    else if (delta < -distance) expanded ? resize() : close();
    else if (Math.abs(delta) < 6 && d.grip) resize();
  }
  return {
    onPointerDown: begin, onPointerMove: move, onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish,
    onClickCapture(e: React.MouseEvent<HTMLElement>) {
      if (eatClick.current && e.detail) { e.preventDefault(); e.stopPropagation(); }
    },
  };
}

export function DrawerHead({ expanded, detail, resize, close, back, children }: {
  expanded: boolean; detail?: Tool; resize: () => void; close: () => void; back: () => void; children: ReactNode;
}) {
  return <div className="sb-tool-head">
    <div className="sb-grip" />
    {detail && <button className="sb-back" type="button" aria-label="Back to practice tools" onClick={back}><ArrowLeft /></button>}
    <h2 className="sb-tools-title">{detail ? tools.find(([name]) => name === detail)?.[1]
      : expanded ? "Practice console" : "Practice tools"}</h2>
    {children}
    <button className="sb-resize" type="button" onClick={resize} aria-expanded={expanded}
      aria-controls="sb-tool-content" aria-label={expanded ? "Collapse to quick drawer" : "Expand practice tools"}>
      {expanded ? <ChevronsDown /> : <ChevronsUp />}
    </button>
    <button type="button" aria-label="Close practice tools" onClick={close}><X /></button>
  </div>;
}

export function PracticeKeys({ lesson, player, loop }: {
  lesson: LessonControls; player: Practice; loop: () => void;
}) {
  function choose(mode: "Rhythm" | "Melody") {
    if (player.source === mode) return;
    if (lesson.local) player.changeMode();
    else player.play(mode);
  }
  const actions = [
    ["Loop", Repeat2, !!player.loop, loop],
    ["Guided practice", BookOpen, !!lesson.step, lesson.guide],
    ["Sing & Strum", MicVocal, lesson.coordinate, lesson.toggleCoordination],
    ["Play from memory", Brain, lesson.memory, lesson.toggleMemory],
  ] as const;
  return <div className="sb-palette" role="group" aria-label="Practice settings">
    <div className="sb-modes" role="group" aria-label="Playback mode">
      {(["Melody", "Rhythm"] as const).map(mode => <button type="button" key={mode} aria-label={mode}
        title={mode} aria-pressed={player.source === mode} disabled={!player.ready} onClick={() => choose(mode)}>
        {mode === "Melody" ? <Music2 /> : <Drum />}
      </button>)}
    </div>
    {actions.map(([label, Icon, active, toggle]) => <button type="button" key={label} aria-label={label}
      title={label} aria-pressed={active} disabled={!player.ready} onClick={toggle}><Icon /></button>)}
  </div>;
}

export function ToolGrid({ select, resources }: { select: (name: Tool) => void; resources: boolean }) {
  return <div className="sb-tool-grid">
    {tools.map(([name, label, Icon]) => (resources || name !== "Resources") &&
      <button key={name} type="button" aria-controls={"sb-tool-" + name} onClick={() => select(name)}>
        <Icon />{label}<ChevronRight />
      </button>)}
  </div>;
}
