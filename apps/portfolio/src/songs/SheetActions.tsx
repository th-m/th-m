import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Fretboard } from "./Fretboard";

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

// Delegate from the page so re-engraving the SVG, opening the rhythm chart
// and switching views never require attaching listeners to individual notes.
export function SheetActions({ root, jump, capo }: {
  root: RefObject<HTMLDivElement | null>; jump: (times: number[], rhythm: boolean) => void; capo: number;
}) {
  const [anchor, setAnchor] = useState<Element | null>(null);
  const activate = useEffectEvent((target: Element) => {
    const data = target.getAttribute("data-seek");
    if (data) jump(data.split(",").map(Number), !!target.closest(".sb-bars"));
  });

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
      if (target && !preview && !window.getSelection()?.toString()) activate(target);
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
    const refresh = new MutationObserver(() => { if (!anchor.isConnected) setAnchor(null); });
    refresh.observe(root.current!, { childList: true, subtree: true });
    return () => refresh.disconnect();
  }, [anchor, root]);

  const name = anchor?.getAttribute("data-shape");
  return anchor && name ? <Diagram anchor={anchor} name={name} capo={capo} /> : null;
}
