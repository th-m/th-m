import { atTime } from "./follow";
import type { Bar } from "./practice";
import { shapeForBar, shapeName, shapes } from "./shapes";
import type { Song } from "./types";

// Fingers 1 (index) to 4 (little), low E to high E. A dash leaves
// the string open or muted as specified in shapes.ts. Each barre here
// uses the index finger, including under the higher fretted notes.
type Fingering = { fingers: string; barre?: [number, number] };
export const fingerings: Record<string, Fingering> = {
  A:       { fingers: "--123-" },
  A7:      { fingers: "--1-3-" },
  Am:      { fingers: "--231-" },
  Asus:    { fingers: "--124-" },
  B7:      { fingers: "-213-4" },
  Bm:      { fingers: "-13421", barre: [1, 5] },
  Bm7:     { fingers: "-13121", barre: [1, 5] },
  C:       { fingers: "-32-1-" },
  C6:      { fingers: "-4231-" },
  "C#7":   { fingers: "-3241-" },
  "C#m7b5": { fingers: "-31---" },
  Cmaj7:   { fingers: "-31---" },
  Cmmaj7:  { fingers: "-31---" },
  D:       { fingers: "---132" },
  D7:      { fingers: "---213" },
  Dm:      { fingers: "---231" },
  Dm7:     { fingers: "---211", barre: [4, 5] },
  "D/A":   { fingers: "---132" },
  "D/C":   { fingers: "-3-142" },
  "D/F#":  { fingers: "1--243" },
  "D/G":   { fingers: "3--142" },
  Dsus:    { fingers: "---134" },
  E:       { fingers: "-231--" },
  E7:      { fingers: "-2-14-" },
  "E7/G#": { fingers: "3-142-" },
  E7sus:   { fingers: "-1234-" },
  Em:      { fingers: "-23---" },
  "Em/D#": { fingers: "--1---" },
  Em7:     { fingers: "-23-4-" },
  Esus:    { fingers: "-234--" },
  F:       { fingers: "134211", barre: [0, 5] },
  "F#7":   { fingers: "131211", barre: [0, 5] },
  "F#m":   { fingers: "134111", barre: [0, 5] },
  G:       { fingers: "21---3" },
  G2:      { fingers: "2--134" },
  G7:      { fingers: "32---1" },
  Gmaj7:   { fingers: "3----1" },
  "G/B":   { fingers: "-1---3" },
  "G/D":   { fingers: "-----3" },
};

export function songChords(song: Song) {
  const names = new Set<string>();
  for (const section of song.sections) {
    for (const line of section.lines) {
      for (const [, chord] of line.matchAll(/\[([^\]]+)\]/g)) {
        if (chord !== "N.C.") names.add(shapeName(chord));
      }
    }
  }
  return [...names];
}

export type Finger = { number: number; fret: number; from: number; to: number };

export function hand(name: string, frets = shapes[shapeName(name)]) {
  const recommendation = fingerings[shapeName(name)];
  const fingers: Finger[] = [];
  if (!recommendation || !frets) return fingers;
  const { fingers: digits, barre } = recommendation;
  for (let i = 0; i < frets.length; i++) {
    const number = Number(digits[i]);
    if (!number || !Number(frets[i])) continue;
    if (number === 1 && barre && i !== barre[0]) continue;
    fingers.push({ number, fret: Number(frets[i]), from: i, to: number === 1 && barre ? barre[1] : i });
  }
  return fingers;
}

export function fingerChanges(current: Finger[], next: Finger[]) {
  const actions: Record<"Keep" | "Move" | "Lift" | "Add", number[]> = {
    Keep: [], Move: [], Lift: [], Add: [],
  };
  for (let number = 1; number <= 4; number++) {
    const a = current.find(f => f.number === number);
    const b = next.find(f => f.number === number);
    if (a && b) {
      const fixed = a.from === b.from && a.to === b.to && a.fret === b.fret;
      actions[fixed ? "Keep" : "Move"].push(number);
    } else if (a || b) actions[a ? "Lift" : "Add"].push(number);
  }
  return actions;
}

type ShapeSpan = { start: number; end: number; name: string; frets?: string };

// Clip to musical time before merging consecutive identical shapes. A
// selected lyric may start mid-chord or end inside a split bar.
export function chordSpans(bars: Bar[], start: number, end: number) {
  const spans: ShapeSpan[] = [];
  for (const bar of bars) {
    if (bar.start >= end) break;
    if (bar.start + bar.duration <= start) continue;
    const chords = bar.chord.split(",");
    chords.forEach((name, i) => {
      const from = Math.max(start, bar.start + bar.duration * i / chords.length);
      const to = Math.min(end, bar.start + bar.duration * (i + 1) / chords.length);
      if (from >= to) return;
      const frets = shapeForBar(name, bar.chord);
      const previous = spans.at(-1);
      if (previous?.name === name && previous.frets === frets) previous.end = to;
      else spans.push({ start: from, end: to, name, frets });
    });
  }
  return spans;
}

export function transitionAt(spans: ShapeSpan[], position: number, looping: boolean) {
  const current = atTime(spans, position);
  if (!current || position >= current.end) return;
  const wrap = looping && current === spans.at(-1);
  const next = wrap ? spans.find(span => span.frets) : atTime(spans, current.end);
  const held = current.name === next?.name && current.frets === next.frets;
  // A rest on the loop pickup delays the landing until the first attack.
  const wait = wrap && next !== spans[0];
  const lead = Math.min(2, current.end - current.start);
  const progress = wait || held ? 0 : Math.max(0, 1 - (current.end - position) / lead);
  return { current, next: held ? undefined : next, progress, wrap, wait };
}
