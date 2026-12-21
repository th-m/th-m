import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Fretboard } from "./Fretboard";
import type { Loop, SheetTarget } from "./loop";

function nearest(target: EventTarget | null, selector: string) {
  return target instanceof Element ? target.closest(selector) : null;
}

function Diagram({ anchor, name, capo }: { anchor: Element; name: string; capo: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const box = ref.current!;
    function place() {
      const rect = anchor.getBoundingClientRect();
      const { width, height } = box.getBoundingClientRect();
      const gap = 10;
      const right = document.documentElement.clientWidth - width - gap;
      const bottom = (document.querySelector(".sb-dock")?.getBoundingClientRect().top ?? innerHeight) - height - gap;
      const x = Math.max(gap, Math.min(right, rect.left + (rect.width - width) / 2));
      const y = Math.max(gap, Math.min(bottom, rect.top + (rect.height - height) / 2));
      const video = document.querySelector(".sb-listen iframe")?.getBoundingClientRect();
      // Prefer the space above or below a chord. On short screens and near
      // the embedded player, try either side instead.
      const candidates = [
        [x, rect.top - gap - height], [x, rect.bottom + gap],
        [rect.right + gap, y], [rect.left - width - gap, y],
      ];
      const [left, top] = candidates.find(([a,b]) => a >= gap && a <= right && b >= gap && b <= bottom &&
        (!video?.width || a >= video.right || a + width <= video.left || b >= video.bottom || b + height <= video.top))
        ?? [x, Math.max(gap, Math.min(bottom, rect.top - gap - height))];
      box.style.left = left + "px";
      box.style.top = top + "px";
      box.hidden = rect.bottom < 0 || rect.top > innerHeight;
    }
    place();
    window.addEventListener("scroll", place, true);
    anchor.setAttribute("aria-describedby", id);
    return () => {
      window.removeEventListener("scroll", place, true);
      anchor.removeAttribute("aria-describedby");
    };
  }, [anchor, name, id]);

  return createPortal(
    <div ref={ref} className="sb-diagram" role="tooltip" id={id}>
      <Fretboard name={name} capo={capo} />
    </div>,
    document.body,
  );
}

function sheetTarget(target: Element): SheetTarget {
  const times = target.getAttribute("data-seek")!.split(",").map(Number);
  const shape = target.getAttribute("data-shape");
  if (shape) {
    const kind = target.closest(".sb-bars, .sb-live-chord") ? "rhythm"
      : target.closest(".sb-staff") ? "scoreChord" : "chord";
    return { times, kind, label: shape };
  }
  const word = target.getAttribute("data-word");
  if (word) return { times, kind: "word", label: word };
  const lyric = target.matches("tspan") ? target : target.querySelector(".abcjs-lyric tspan");
  return { times, kind: "note", label: lyric?.textContent?.trim() || "Note" };
}

// The printed sheet can change while a loop is running. Mark new targets
// when a tool opens or a score is engraved, independently of the playhead.
function showLoop(page: Element, loop: Loop) {
  if (loop.phase === "start") return;
  const first = loop.first;
  const last = loop.phase === "active" ? loop.last : undefined;
  function decorate(el: Element) {
    const { times, kind } = sheetTarget(el);
    const edge = (point: typeof first) => kind === point.kind && times.includes(point.time);
    const start = edge(first);
    const end = last && edge(last);
    const inside = loop.phase === "active" && times.some(t => t >= loop.start && t < loop.end);
    if (start || end || inside) el.setAttribute("data-loop", start && end ? "both" : start ? "start" : end ? "end" : "inside");
    else el.removeAttribute("data-loop");
  }
  page.querySelectorAll(".sb-paper [data-seek]").forEach(decorate);
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === "attributes") {
        const target = change.target as Element;
        if (target.matches(".sb-paper [data-seek]")) decorate(target);
      }
      for (const el of change.addedNodes) {
        if (!(el instanceof Element)) continue;
        if (el.matches(".sb-paper [data-seek]")) decorate(el);
        el.querySelectorAll(".sb-paper [data-seek]").forEach(decorate);
      }
    }
  });
  observer.observe(page, { childList: true, subtree: true, attributeFilter: ["data-seek"] });
  return () => {
    observer.disconnect();
    page.querySelectorAll("[data-loop]").forEach(el => el.removeAttribute("data-loop"));
  };
}

// Delegate from the page so re-engraving the SVG, opening the rhythm chart
// and switching views never require attaching listeners to individual notes.
export function SheetActions({ root, jump, capo, loop }: {
  root: RefObject<HTMLDivElement | null>; jump: (hit: SheetTarget) => void; capo: number; loop?: Loop;
}) {
  const [anchor, setAnchor] = useState<Element | null>(null);
  const activate = useEffectEvent((target: Element) => {
    if (loop) setAnchor(null);
    jump(sheetTarget(target));
  });
  useEffect(() => {
    if (loop && root.current) return showLoop(root.current, loop);
  }, [root, loop]);

  useEffect(() => {
    const page = root.current!;
    const listeners = new AbortController();
    const { signal } = listeners;
    let hold = 0;
    let preview = false;
    let keyboard = false;
    let pressed = false;
    let touch = false;
    const cancel = () => window.clearTimeout(hold);
    const close = () => { cancel(); keyboard = false; setAnchor(null); };
    // Tabbing to a new staff can scroll the window under a stationary
    // mouse. Keep the focused diagram attached until the pointer moves.
    page.addEventListener("pointerover", e => {
      if (!keyboard && e.pointerType === "mouse") setAnchor(nearest(e.target, "[data-shape]"));
    }, { signal });
    page.addEventListener("pointerout", e => {
      if (!keyboard && e.pointerType === "mouse" && !nearest(e.relatedTarget, "[data-shape]")) close();
    }, { signal });
    page.addEventListener("pointermove", e => {
      if (keyboard && e.pointerType === "mouse") {
        keyboard = false;
        setAnchor(nearest(e.target, "[data-shape]"));
      }
    }, { signal });
    page.addEventListener("focusin", e => {
      const chord = nearest(e.target, "[data-shape]");
      if (chord && !pressed && !touch) {
        keyboard = true;
        setAnchor(chord);
      }
    }, { signal });
    page.addEventListener("focusout", () => { if (keyboard) close(); }, { signal });
    // A quick tap seeks. A long press only previews the fingering.
    document.addEventListener("pointerdown", e => {
      pressed = true;
      touch = e.pointerType !== "mouse";
      keyboard = false;
      preview = false;
      if (e.pointerType === "mouse") return;
      close();
      const chord = nearest(e.target, "[data-shape]");
      if (chord && page.contains(chord)) hold = window.setTimeout(() => {
        preview = true;
        setAnchor(chord);
      }, 450);
    }, { signal });
    page.addEventListener("contextmenu", e => {
      if (nearest(e.target, "[data-shape]")) e.preventDefault();
    }, { signal });
    document.addEventListener("pointerup", () => { cancel(); pressed = false; }, { signal });
    document.addEventListener("pointercancel", () => { close(); pressed = false; }, { signal });
    page.addEventListener("click", e => {
      const target = nearest(e.target, "[data-seek]");
      // A second click can select the word in the browser. Let it finish
      // a single-word loop without changing ordinary text selection.
      const double = e.detail === 2 && page.dataset.loopState === "end";
      if (target && !preview && (double || !window.getSelection()?.toString())) {
        if (double) window.getSelection()?.removeAllRanges();
        activate(target);
      }
      preview = false;
    }, { signal });
    page.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = nearest(e.target, "[data-seek]");
      if (target) {
        e.preventDefault();
        if (!e.repeat) activate(target);
      }
    }, { signal });
    document.addEventListener("keydown", e => { touch = false; if (e.key === "Escape") close(); }, { signal });
    window.addEventListener("scroll", () => { if (!keyboard) close(); }, { capture: true, signal });
    window.addEventListener("resize", close, { signal });
    return () => { cancel(); listeners.abort(); };
  }, [root]);

  useEffect(() => {
    if (!anchor) return;
    const refresh = new MutationObserver(() => {
      if (!anchor.isConnected || anchor.hasAttribute("data-masked")) setAnchor(null);
    });
    refresh.observe(root.current!, { childList: true, subtree: true, attributeFilter: ["data-masked"] });
    return () => refresh.disconnect();
  }, [anchor, root]);

  const name = !anchor?.hasAttribute("data-masked") && anchor?.getAttribute("data-shape");
  return anchor && name ? <Diagram anchor={anchor} name={name} capo={capo} /> : null;
}
