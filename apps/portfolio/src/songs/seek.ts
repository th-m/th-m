import type { buildFollow, Word } from "./follow";
import type { Arrangement, Passage } from "./practice";
import type { Song } from "./types";

export type WordTarget = Word & { times: number[] };
export type LineTargets = { words: WordTarget[]; chords: number[][] };

// Invert the same map that drives highlighting. One printed word may cover
// multiple notes, span a chord boundary and appear on several passes.
export function seekTargets(song: Song, follow: ReturnType<typeof buildFollow>, chart: Arrangement) {
  const lines = song.sections.map(s => s.lines.map((): LineTargets => ({ words: [], chords: [] })));
  for (const row of follow.rows) {
    const targets = lines[row.section][row.line];
    const seen = new Set<Word>();
    for (const [note, word] of row.words) {
      if (seen.has(word)) continue;
      seen.add(word);
      let target = targets.words.find(t => t.from === word.from);
      if (!target) {
        target = { from: word.from, to: word.to, times: [] };
        targets.words.push(target);
      }
      target.times.push(note.start);
    }
  }
  for (const { section, line, index, start } of follow.changes) {
    (lines[section][line].chords[index] ??= []).push(start);
  }

  const rhythm = song.rhythm.map(part => part.bars.trim().split(/\s+/).map(cell =>
    cell.split(",").map((): number[] => [])));
  for (const bar of chart.bars) {
    const cell = rhythm[bar.rhythm]?.[bar.cell];
    cell?.forEach((times, i) => times.push(bar.start + bar.duration * i / cell.length));
  }
  return { lines, rhythm };
}

const contains = (passage: Passage, time: number) => time >= passage.start && time < passage.end;

// Prefer the current pass through a shared refrain. Between refrains, use
// the next one. Keep an isolated practice section only for jumps within it.
export function pickTime(times: number[], position: number, sections: Passage[], selected: number) {
  const current = sections[selected] ?? sections.find(s => contains(s, position));
  const local = current && times.filter(t => contains(current, t));
  const time = local?.length
    ? local.reduce((best, t) => Math.abs(t - position) < Math.abs(best - position) ? t : best)
    : times.find(t => t >= position) ?? times.at(-1);
  if (time === undefined) return;
  return { time, section: sections[selected] && contains(sections[selected], time) ? selected : -1 };
}
