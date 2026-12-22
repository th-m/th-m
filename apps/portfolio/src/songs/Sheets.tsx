import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { firstChord, firstWordEnd, maskScore, type CueMask, type Stage } from "./recall";
import type { Change, Row, Word } from "./follow";
import type { Practice } from "./usePractice";
import type { Arrangement, Vocal } from "./practice";
import type { LineTargets } from "./seek";
import { markScore } from "./scoreTargets";
import { PlayIcon } from "./PlayerControls";
import type { Song } from "./types";

export function SectionTitle({ name, cue, cueFreeName }: { name: string; cue?: string; cueFreeName?: string }) {
  return <h2 className="sb-section" data-accent={/chorus|refrain/i.test(name)}>
    {cueFreeName ? <><span className="sb-with-cues">{name}</span><span className="sb-no-cues">{cueFreeName}</span></> : name}
    {cue && <em>{cue}</em>}
  </h2>;
}

// Leave the next line in view whenever possible. Only follow a new line
// or a viewport change, so reading ahead doesn't fight the audio clock.
function followLine(line: Element | null | undefined) {
  if (!line?.isConnected) return;
  const page = line.closest(".sb-page")!;
  const dock = page.querySelector(".sb-dock")!;
  const tools = page.querySelector(".sb-tools")!;
  const controls = page.querySelector(".sb-controls")!;
  function reveal() {
    if (!line?.isConnected || window.matchMedia("print").matches) return;
    const drawer = page.matches("[data-mobile=true][data-drawer=true]");
    if (drawer && page.matches("[data-console=true]")) return;
    const header = getComputedStyle(controls).position === "sticky" ? controls.getBoundingClientRect().bottom : 0;
    const top = header + 12 + (guide?.getBoundingClientRect().height ?? 0);
    const bottom = dock.getBoundingClientRect().top - (drawer ? tools.getBoundingClientRect().height : 0) - 12;
    if (bottom <= top) return;
    const rect = line.getBoundingClientRect();
    const room = Math.max(0, bottom - top - rect.height);
    if (rect.top >= top && rect.bottom + Math.min(48, room * .15) <= bottom) return;
    const delta = rect.top - top - room * .28;
    const instant = Math.abs(delta) > bottom - top || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: delta, behavior: instant ? "instant" : "smooth" });
  }
  // The tempo controls can change the reading area during a held note.
  const observer = new ResizeObserver(reveal);
  observer.observe(dock, { box: "border-box" });
  observer.observe(controls, { box: "border-box" });
  if (page.matches("[data-mobile=true]")) observer.observe(tools, { box: "border-box" });
  const drawerChanges = new MutationObserver(reveal);
  drawerChanges.observe(page, { attributeFilter: ["data-drawer", "data-console"] });
  const guide = document.querySelector(".sb-guidance");
  if (guide) observer.observe(guide, { box: "border-box" });
  window.addEventListener("resize", reveal);
  return () => {
    window.removeEventListener("resize", reveal);
    observer.disconnect();
    drawerChanges.disconnect();
  };
}

// Offsets omit bracketed chords. A word like "com[E7]posing" can cross
// two grid cells and still light up as a single word.
function phrase(text: string, offset: number, lyric: string, visibleUntil: number, targets?: LineTargets, word?: Word) {
  // Include unaligned words and punctuation, even before audio is ready.
  const fragment = (from: number, to: number) => {
    const cutoff = Math.max(from, Math.min(to, visibleUntil - offset));
    return <>{text.slice(from, cutoff)}{cutoff < to &&
      <span data-masked="true" aria-hidden="true">{text.slice(cutoff, to)}</span>}</>;
  };
  if (!targets) return fragment(0, text.length);
  const pieces = [];
  let cursor = 0;
  for (const { from, to, times } of targets.words) {
    if (to <= offset || from >= offset + text.length) continue;
    const start = Math.max(0, from - offset);
    const end = to - offset;
    const part = text.slice(start, end);
    const masked = from >= visibleUntil;
    pieces.push(<span key={from}>
      {cursor < start && fragment(cursor, start)}
      <span role="button" tabIndex={from < offset ? -1 : 0} data-seek={times.join(",")}
        data-masked={masked || undefined} data-word={lyric.slice(from, to)}
        aria-label={masked ? "Jump to word " + (targets.words.findIndex(t => t.from === from) + 1) : "Jump to " + lyric.slice(from, to)}>
        {from === word?.from ? <mark>{part}</mark> : part}
      </span>
    </span>);
    cursor = end;
  }
  return <>{pieces}{cursor < text.length && fragment(cursor, text.length)}</>;
}

const Lyric = memo(function Lyric({ text, active, word, chord, alternate, targets, stage }: {
  text: string; active: boolean; word?: Word; chord?: number; alternate?: string; targets?: LineTargets; stage: Stage;
}) {
  const parts = text.split(/\[([^\]]+)\]/g);
  const words = parts.filter((_, i) => i % 2 === 0).join("");
  const visibleUntil = stage === "Perform" ? 0 : stage === "Memorize" ? firstWordEnd(words) : Infinity;
  const first = stage === "Recall" ? firstChord(text) : -1;
  const symbol = (i: number) => {
    const index = (i - 1) / 2;
    const current = chord === index;
    const name = current && alternate ? alternate : parts[i];
    const times = targets?.chords[index];
    const masked = stage !== "Learn" && index !== first && name !== "N.C.";
    return <b key={i} className={current ? "sb-current-chord" : undefined}
      data-seek={times?.join(",")} data-shape={name} role="button" tabIndex={times ? 0 : -1}
      aria-label={masked ? "Jump to chord " + (index + 1) : "Jump to " + name + " chord"}
      data-masked={masked || undefined} data-variation={current && !masked ? alternate : undefined}>{parts[i]}</b>;
  };
  if (!words.trim() && parts.length > 1) return (
    <div className="sb-changes" aria-current={active ? "step" : undefined}>
      {parts.map((_, i) => i % 2 === 1 && symbol(i))}
    </div>
  );
  let offset = 0;
  return (
    <p className="sb-line" aria-current={active ? "step" : undefined}
      data-uncued-chords={parts.some((part, i) => i > 0 && i % 2 === 0 && !part.trim()) || undefined}>
      {parts.map((part, i) => {
        if (i % 2) return null;
        const content = phrase(part, offset, words, visibleUntil, targets, word);
        offset += part.length;
        return <span key={i}>{i > 0 && symbol(i - 1)}<span>{content}</span></span>;
      })}
    </p>
  );
});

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

export const Chords = memo(function Chords({ song, row, word, change, shape, playing, targets, mask }: {
  mask?: CueMask;
  song: Song; row?: Row; word?: Word; change?: Change; shape?: string; playing: boolean;
  targets?: LineTargets[][];
}) {
  const { groups, height } = columns(song.sections);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (row && playing) return followLine(ref.current?.querySelector("[aria-current=step]"));
  }, [row, playing]);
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
              {lines.map((line, k) => {
                const section = (i === 0 ? 0 : groups[0].length) + j;
                const active = row?.section === section && row.line === k;
                const chord = change?.section === section && change.line === k ? change.index : undefined;
                const alternate = chord !== undefined && shape !== change?.name ? shape : undefined;
                const stage = active && mask?.hint ? "Learn" : mask?.stage ?? "Learn";
                return <Lyric key={k} text={line} active={active} stage={stage} word={active ? word : undefined}
                  targets={targets?.[section][k]} chord={chord} alternate={alternate} />;
              })}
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

export const Score = memo(function Score({ song, onReady, note, playing, melody, chart, mask }: {
  mask?: CueMask;
  song: Song; onReady: (ready: boolean) => void; note?: Vocal; playing: boolean; melody: boolean; chart?: Arrangement;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [heads, setHeads] = useState<NodeListOf<SVGGElement>[]>([]);
  useLayoutEffect(() => {
    if (chart && heads.length && ref.current) markScore(ref.current.querySelectorAll<HTMLDivElement>(".sb-staff"), song, chart);
  }, [chart, heads, song]);
  useLayoutEffect(() => {
    if (ref.current && heads.length && mask) return maskScore(ref.current, mask);
  }, [mask, heads, chart]);
  const group = note && heads[note.part]?.[note.note];
  const system = group?.ownerSVGElement;
  useEffect(() => {
    if (playing) return followLine(system);
  }, [system, playing]);
  useEffect(() => {
    if (!group || !note) return;
    const lyric = group.querySelectorAll(".abcjs-lyric tspan")[note.verse ?? 0];
    const chord = note.chordNote === undefined ? undefined : heads[note.part][note.chordNote]?.querySelector(".abcjs-chord");
    if (melody) group.classList.add("sb-playing-note");
    lyric?.classList.add("sb-current-lyric");
    chord?.classList.add("sb-current-chord");
    return () => {
      group.classList.remove("sb-playing-note");
      lyric?.classList.remove("sb-current-lyric");
      chord?.classList.remove("sb-current-chord");
    };
  }, [note, group, heads, melody]);
  useEffect(() => {
    const root = ref.current!;
    let cancelled = false;
    const small = window.matchMedia("screen and (max-width: 700px)");
    let cleanup: (() => void) | undefined;
    import("abcjs").then(({ default: abc }) => {
      if (cancelled) return;
      const systems = root.querySelectorAll<HTMLDivElement>(".sb-staff");
      function engrave(compact: boolean) {
        song.score.forEach(({ name: title, cueFreeName, abc: music }, i) => {
          const name = cueFreeName ?? title;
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
      <SectionTitle name={part.name} cueFreeName={part.cueFreeName} />
      <div className="sb-scroll" tabIndex={0} aria-label={part.cueFreeName ?? part.name}><div className="sb-staff" /></div>
    </section>)}
  </div>;
});
