import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import type { Practice } from "./usePractice";
import type { Vocal } from "./practice";
import { PlayIcon } from "./PlayerControls";
import type { Song } from "./types";

export function SectionTitle({ name, cue }: { name: string; cue?: string }) {
  return <h2 className="sb-section" data-accent={/chorus|refrain/i.test(name)}>
    {name}{cue && <em>{cue}</em>}
  </h2>;
}

function Lyric({ text }: { text: string }) {
  const parts = text.split(/\[([^\]]+)\]/g);
  const words = parts.filter((_, i) => i % 2 === 0).join("").trim();
  if (!words && parts.length > 1) return (
    <div className="sb-changes">{parts.map((part, i) => i % 2 === 1 && <b key={i}>{part}</b>)}</div>
  );
  return (
    <p className="sb-line">
      <span>{parts[0]}</span>
      {parts.map((part, i) => i % 2 === 1 &&
        <span key={i}><b>{part}</b>{parts[i+1]}</span>)}
    </p>
  );
}

// Split only between sections, keeping the two columns close in length.
function columns(sections: Song["sections"]) {
  const heights = sections.map(({ lines, cue }) => lines.length + 1.1 + (cue ? .25 : 0));
  const total = heights.reduce((a, b) => a + b, 0);
  let split = sections.length;
  let height = total;
  let left = 0;
  heights.forEach((h, i) => {
    left += h;
    const longest = Math.max(left, total - left);
    if (longest < height) {
      split = i + 1;
      height = longest;
    }
  });
  return { height, groups: [sections.slice(0, split), sections.slice(split)].filter((group) => group.length) };
}

export const Chords = memo(function Chords({ song }: { song: Song }) {
  const { groups, height } = columns(song.sections);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    // Measure once in the final typeface. Scale only unusually long lines.
    const fit = () => {
      for (const line of node.querySelectorAll<HTMLElement>(".sb-line")) {
        line.style.removeProperty("--fit");
        if (line.scrollWidth > line.clientWidth) {
          line.style.setProperty("--fit", String((line.clientWidth-1)/line.scrollWidth));
        }
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    document.fonts.ready.then(() => { if (node.isConnected) fit(); });
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="sb-columns" data-dense={height > 22}
      style={{ "--lyric-size": Math.min(2.35, 48 / height) } as CSSProperties}>
      {groups.map((group, i) => (
        <div key={i}>
          {group.map(({ name, lines, cue }, j) => (
            <section key={j}>
              <SectionTitle name={name} cue={cue} />
              {lines.map((line, k) => <Lyric key={k} text={line} />)}
            </section>
          ))}
        </div>
      ))}
    </div>
  );
});

export function GuitarTab({ song, player }: { song: Song; player: Practice }) {
  return <div className="sb-parts">
    <p className="sb-tuning">Standard tuning · E A D G B E{song.capo ? ` · Frets relative to capo ${song.capo}` : ""}</p>
    {song.tab.map((part, i) => {
      const active = player.playing && player.source === "Tabs" && player.tab === i;
      return <section key={i}>
        <button className="sb-action" type="button" disabled={!player.ready}
          aria-label={(active ? "Pause " : "Play ") + part.name} onClick={() => player.play("Tabs", i)}>
          <PlayIcon pause={active}/>{active ? "Pause" : "Play"}
        </button>
        <SectionTitle name={part.name} />
        <p>{part.note}</p>
        <pre tabIndex={0} aria-label={part.name}>{part.text}</pre>
      </section>;
    })}
  </div>;
}

export const Score = memo(function Score({ song, onReady, note, playing }: {
  song: Song; onReady: (ready: boolean) => void; note?: Vocal; playing: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [heads, setHeads] = useState<NodeListOf<SVGGElement>[]>([]);
  const previousSystem = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!note) return;
    const group = heads[note.part]?.[note.note];
    if (!group) return;
    group.classList.add("sb-playing-note");
    const system = group.ownerSVGElement;
    if (playing && system && previousSystem.current !== system) {
      previousSystem.current = system;
      const top = document.querySelector(".sb-controls")?.getBoundingClientRect().bottom ?? 0;
      const bottom = document.querySelector(".sb-dock")?.getBoundingClientRect().top ?? innerHeight;
      const rect = system.getBoundingClientRect();
      if (rect.top < top || rect.bottom > bottom) {
        window.scrollBy({ top: rect.top - top - 20, behavior: "instant" });
      }
    }
    return () => group.classList.remove("sb-playing-note");
  }, [note, heads, playing]);
  useEffect(() => {
    const root = ref.current!;
    let cancelled = false;
    const small = window.matchMedia("screen and (max-width: 700px)");
    let cleanup: (() => void) | undefined;
    import("abcjs").then(({ default: abc }) => {
      if (cancelled) return;
      const systems = root.querySelectorAll<HTMLDivElement>(".sb-staff");
      function engrave(compact: boolean) {
        song.score.forEach(({ name, abc: music }, i) => {
          abc.renderAbc(systems[i], music, {
            responsive: "resize", staffwidth: compact ? 420 : 800, oneSvgPerLine: true, add_classes: true,
            wrap: { preferredMeasuresPerLine: compact ? 2 : 4, minSpacing: 1.45, maxSpacing: 2.75 },
            foregroundColor: "currentColor", paddingtop: 4, paddingbottom: 6, paddingleft: 4, paddingright: 4,
            ariaLabel: name, format: { stretchlast: true, vocalfont: "Times-Roman 15" },
          });
          // Leave a little space between adjacent syllables in tightly beamed passages.
          for (const text of systems[i].querySelectorAll("text.abcjs-lyric")) {
            text.setAttribute("font-size", "18");
          }
          systems[i].querySelectorAll("svg").forEach((svg, line) => {
            svg.setAttribute("aria-label", `${name}, line ${line + 1}`);
          });
        });
        setHeads(Array.from(systems, staff => staff.querySelectorAll<SVGGElement>("g.abcjs-note")));
      }
      const fit = () => engrave(small.matches);
      const print = () => engrave(false);
      fit();
      small.addEventListener("change", fit);
      window.addEventListener("beforeprint", print);
      window.addEventListener("afterprint", fit);
      cleanup = () => {
        small.removeEventListener("change", fit);
        window.removeEventListener("beforeprint", print);
        window.removeEventListener("afterprint", fit);
      };
      setStatus("done");
      onReady(true);
    }).catch(() => { if (!cancelled) setStatus("error"); });
    return () => { cancelled = true; cleanup?.(); };
  }, [song, onReady]);
  return <div ref={ref} className="sb-parts sb-score">
    <p className="sb-tuning">{song.scoreNote}</p>
    {status === "loading" && <p role="status">Setting the music…</p>}
    {status === "error" && <p role="alert">The score couldn’t load. Refresh to try again.</p>}
    {song.score.map((part, i) => <section key={i}>
      <SectionTitle name={part.name} />
      <div className="sb-scroll" tabIndex={0} aria-label={part.name}><div className="sb-staff" /></div>
    </section>)}
  </div>;
});
