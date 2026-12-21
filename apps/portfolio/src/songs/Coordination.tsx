import { useMemo } from "react";
import type { Row } from "./follow";
import type { Gesture } from "./guitar";
import type { Vocal } from "./practice";
import { cueMask, type CueMask } from "./recall";
import type { Song } from "./types";
import type { Practice } from "./usePractice";
import "./coordination.css";

const gestures = {
  bass: "Bass", pluck: "Pluck", pinch: "Pinch", down: "↓", up: "↑",
  hold: "Hold", rest: "Rest", mute: "Mute",
};

function instruction({ kind, strings }: Gesture) {
  if (kind === "down" || kind === "up") return kind === "down" ? "Down strum" : "Up strum";
  if (kind === "hold") return "Let ring";
  if (kind === "rest") return "Guitar rests";
  if (kind === "mute") return "Muted hit";
  return gestures[kind] + (strings.length === 1 ? " · string " : " · strings ") + strings.join(" ");
}

// The score has one vocal event per note head, including graces and ties.
// A single sung syllable can extend across several of these and a barline.
function vocalCues(melody: Vocal[], mask: CueMask) {
  const cues: { start: number; end: number; text: string }[] = [];
  for (const [i, note] of melody.entries()) {
    const previous = melody[i - 1];
    const grace = previous && previous.part === note.part && previous.note === note.note;
    const text = mask?.hideLyric([note.start]) ? "" : note.syllable?.replace(/^\d+\.\s*/, "").trim() ?? "";
    const last = cues.at(-1);
    const end = note.start + note.duration;
    if (last && (note.continuation || grace)) last.end = end;
    else cues.push({ start: note.start, end, text });
  }
  return cues;
}

type Props = {
  song: Song;
  player: Pick<Practice, "source" | "position" | "chart" | "follow" | "gestures" | "loop" | "section">;
  lyrics: "all" | "first" | "none";
  showChord: boolean;
  hint?: Row;
};

export function Coordination({ song, player, lyrics, showChord, hint }: Props) {
  const { chart, position, follow, loop, section, source } = player;
  const vocals = useMemo(() => {
    const stage = lyrics === "all" ? "Learn" : lyrics === "first" ? "Memorize" : "Perform";
    return vocalCues(chart?.melody ?? [], cueMask(song, follow, stage, hint));
  }, [chart, song, follow, lyrics, hint]);
  const index = chart?.bars.findIndex(b => b.start <= position && position < b.start + b.duration) ?? -1;
  const bar = chart?.bars[index];
  const steps = player.gestures?.[index];
  const local = source === "Melody" || source === "Rhythm";
  if (!local || !bar || !steps?.length) {
    return <div className="sb-coordination sb-coordination-empty">
      {local ? "Preparing the beat guide…" : "Play Melody or Rhythm to follow the beat guide."}
    </div>;
  }

  const range = loop?.phase === "active" ? loop : chart?.sections[section];
  const from = Math.max(bar.start, range?.start ?? 0);
  const to = Math.min(bar.start + bar.duration, range?.end ?? Infinity);
  const voice = vocals.filter(cue => cue.start < to - 1e-8 && cue.end > from + 1e-8);
  const singing = voice.find(cue => cue.start <= position && position < cue.end);
  const [beats, unit] = song.meter.split("/").map(Number);
  const pulse = song.pulse === "♩." ? 3 : 2;
  const pickup = bar.chord === "N.C." && bar.duration < beats * 8 / unit;
  const offset = pickup ? beats * 8 / unit - bar.duration : 0;
  const current = Math.floor(position - bar.start);
  const chords = bar.chord.split(",");
  const shape = chords[Math.floor((position - bar.start) * chords.length / bar.duration)];
  const initialPickup = chart?.bars[0].chord === "N.C." && chart.bars[0].duration < beats * 8 / unit;
  const number = initialPickup ? index : index + 1;
  const pct = (n: number) => n / bar.duration * 100 + "%";
  return <div className="sb-coordination" role="group" aria-label="Voice and guitar by beat">
    <div className="sb-coordination-head">
      <span>{pickup ? "Pickup" : "Bar " + number}</span>
      {showChord && shape !== "N.C." && <b>{shape}</b>}
      <strong>{singing ? singing.text || "Sing" : voice.length ? "Vocal rest" : "Instrumental"}</strong>
      <span>{instruction(steps[current])}</span>
    </div>
    <div className="sb-beats" data-count={steps.length} data-latter={current >= steps.length / 2}>
      {steps.map((gesture, i) => {
        const n = i + offset;
        const offbeat = i === 0 ? Math.ceil(n / 2) + " &" : "&";
        const count = pulse === 3 ? n + 1 : n % 2 ? offbeat : n / 2 + 1;
        const outside = bar.start + i >= to || bar.start + i + 1 <= from;
        return <span key={i} className="sb-beat" role="group" data-gesture={gesture.kind}
          data-pulse={n % pulse === 0} data-outside={outside}
          aria-label={`${count}, ${instruction(gesture)}`} aria-current={i === current ? "step" : undefined}>
          <span>{count}</span><b>{gestures[gesture.kind]}</b>
        </span>;
      })}
      {voice.map(cue => {
        const start = Math.max(cue.start, from);
        const duration = Math.min(cue.end, to) - start;
        return <span key={cue.start} className="sb-vocal-cue" data-syllable={cue.text}
          data-long={duration > 1} data-short={duration < 1} aria-current={cue === singing || undefined}
          style={{ left: pct(start - bar.start), width: pct(duration) }}>
          {cue.text && <span>{cue.text}</span>}
        </span>;
      })}
    </div>
  </div>;
}
