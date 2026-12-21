import { atTime, type buildFollow } from "./follow";
import type { Arrangement } from "./practice";

export type TargetKind = "word" | "chord" | "rhythm" | "note" | "scoreChord";
export type SheetTarget = { times: number[]; kind: TargetKind; label: string };
type Point = { time: number; until: number; kind: TargetKind; label: string };
export type LoopRange = { phase: "active"; first: Point; last: Point; start: number; end: number };
export type Loop = { phase: "start" } | { phase: "end"; first: Point } | LoopRange;

// The second pick is inclusive. Printed chord changes can span several bars,
// whereas a symbol in the rhythm grid represents only its share of one bar.
export function loopPoint(
  chart: Arrangement, follow: ReturnType<typeof buildFollow>, time: number,
  { kind, label }: Pick<SheetTarget, "kind" | "label">,
): Point {
  let until = chart.duration;
  if (kind === "word") {
    const row = atTime(follow.rows, time);
    const note = atTime(chart.melody, time);
    const word = note && row?.words.get(note);
    if (word && row) {
      for (const [n, w] of row.words) {
        if (w === word) until = n.start + n.duration;
      }
    }
  } else if (kind === "note") {
    const i = chart.melody.findIndex(n => n.start === time);
    const head = chart.melody[i];
    // Include a grace note's principal note and any tied continuation.
    for (let j = i; j >= 0 && j < chart.melody.length; j++) {
      const n = chart.melody[j];
      if (!n.continuation && (n.part !== head.part || n.note !== head.note)) break;
      until = n.start + n.duration;
    }
  } else if (kind === "rhythm") {
    const bar = atTime(chart.bars, time);
    if (bar) until = time + bar.duration / bar.chord.split(",").length;
  } else {
    until = follow.changes.find(c => c.start > time + 1e-8)?.start ?? chart.duration;
  }
  return { time, until: Math.min(until, chart.duration), kind, label };
}

export function loopRange(a: Point, b: Point): LoopRange {
  const [first, last] = a.time <= b.time ? [a, b] : [b, a];
  return { phase: "active", first, last, start: first.time, end: last.until };
}

// At a barline the left extension uses the preceding bar and the right
// extension uses the following bar. Pickups and short endings can differ.
export function expandLoop(chart: Arrangement, range: LoopRange): LoopRange {
  const left = atTime(chart.bars, range.start - 1e-8);
  const right = atTime(chart.bars, range.end + 1e-8);
  return {
    ...range,
    start: Math.max(0, range.start - (left?.duration ?? 0)),
    end: Math.min(chart.duration, range.end + (right?.duration ?? 0)),
  };
}
