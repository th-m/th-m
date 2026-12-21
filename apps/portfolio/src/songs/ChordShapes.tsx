import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { chordSpans, fingerChanges, hand, songChords, transitionAt } from "./fingerings";
import { Fretboard } from "./Fretboard";
import type { Song } from "./types";
import type { Practice } from "./usePractice";
import "./chord-shapes.css";

type Props = {
  song: Song;
  player: Practice;
  animate: boolean;
  setAnimate: (value: boolean) => void;
  masked: boolean;
};

function ChangePreview({ capo, player }: { capo: number; player: Practice }) {
  const { chart, loop, section, position, source } = player;
  const looping = loop?.phase === "active";
  const range = looping ? loop : chart?.sections[section];
  const start = range?.start ?? 0;
  const end = range?.end ?? chart?.duration ?? 0;
  const spans = useMemo(() => chart ? chordSpans(chart.bars, start, end) : [], [chart, start, end]);
  if (source !== "Melody" && source !== "Rhythm") {
    return <p>Switch to Melody or Rhythm to follow chord changes.</p>;
  }
  const change = transitionAt(spans, position, looping);
  if (!change) return null;
  const { current, next, progress, wrap, wait } = change;
  const from = hand(current.name, current.frets);
  const actions = next && fingerChanges(from, hand(next.name, next.frets));
  const transition = actions && { from, keep: actions.Keep, progress };
  return <div className="sb-shape-preview" role="group" aria-label="Chord changes">
    <div className="sb-shape-pair">
      <div>
        <span>Now</span>
        <Fretboard capo={capo} name={current.name} frets={current.frets} />
      </div>
      {next && <div>
        <span>{wait ? "After rest" : wrap ? "Loop start" : "Next"}</span>
        <Fretboard capo={capo} name={next.name} frets={next.frets} transition={transition} />
      </div>}
    </div>
    {actions && <div className="sb-finger-cues">
      {Object.entries(actions).map(([action, numbers]) => numbers.length > 0 &&
        <span key={action} data-action={action}>{action} {numbers.join(", ")}</span>)}
    </div>}
  </div>;
}

// Music can advance many times a second. Keep stationary diagrams and
// their buttons independent of every clock update.
const Pins = memo(function Pins({ song, pins, toggle }: {
  song: Song; pins: string[]; toggle: (name: string) => void;
}) {
  const names = useMemo(() => songChords(song), [song]);
  return <>
    <div className="sb-shape-choices" role="group" aria-label={`Chords in ${song.title}`}>
      {names.map(name => <button key={name} type="button" aria-pressed={pins.includes(name)}
        onClick={() => toggle(name)}>{name}</button>)}
    </div>
    <div className="sb-shape-pair sb-shape-pins" role="group" aria-label="Pinned fretboards">
      {pins.length > 0
        ? pins.map(name => <Fretboard key={name} name={name} capo={song.capo} />)
        : <p>Select a chord to see its shape.</p>}
    </div>
  </>;
});

export function ChordShapes({ song, player, animate, setAnimate, masked }: Props) {
  const [pins, setPins] = useState<string[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = panel.current?.closest(".sb-tool-body");
    if (!panel.current || !body || !body.clientHeight || !animate) return;
    // Keep the two live diagrams and the first pair of pins in the same
    // viewport. Only scroll the tools, never the song or the page.
    body.scrollTop += panel.current.getBoundingClientRect().top - body.getBoundingClientRect().top;
  }, [animate, masked]);
  const toggle = useCallback((name: string) => {
    setPins(previous => previous.includes(name)
      ? previous.filter(chord => chord !== name)
      : [...previous, name]);
  }, []);

  if (masked) return <div className="sb-shapes"><p>Chord shapes are hidden during recall.</p></div>;
  return <div ref={panel} className="sb-shapes">
    <div className="sb-shape-settings">
      <label className="sb-guitar-toggle">
        <input type="checkbox" checked={animate} onChange={e => setAnimate(e.target.checked)} />
        Animate chord changes
      </label>
      <span aria-live="polite">{pins.length} pinned</span>
    </div>
    {animate && <ChangePreview player={player} capo={song.capo} />}
    <Pins song={song} pins={pins} toggle={toggle} />
    {(pins.length > 0 || animate) && <p className="sb-finger-key">1 index · 2 middle · 3 ring · 4 little</p>}
  </div>;
}
