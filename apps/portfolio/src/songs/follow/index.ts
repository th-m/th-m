import type { Arrangement, Vocal } from "../practice";
import type { Song } from "../types";
import { ballads } from "./ballads";
import { carols } from "./carols";
import { hymns } from "./hymns";

const timings = { ...ballads, ...carols, ...hymns };

type Place = { section: number; line: number; start: number };
export type Change = Place & { index: number; name: string };
export type Word = { from: number; to: number };
export type Row = Place & { words: Map<Vocal, Word> };

// Compare letters only. The staff hyphenates syllables and numbers shared
// verses, while the chord sheet puts chord names inside some words.
function letters(text: string) {
  return text.toLowerCase().replace(/[^a-z]/g, "");
}

function matchWords(text: string, notes: Vocal[]) {
  const mapping = new Map<Vocal, Word>();
  const lyric = text.replace(/\[[^\]]+\]/g, "");
  const tokens = Array.from(lyric.matchAll(/\S+/g), match => ({
    from: match.index!, to: match.index! + match[0].length, text: letters(match[0]),
  }));
  const printed = letters(lyric);
  let offset = 0;
  let token = 0;
  let boundary = tokens[0]?.text.length ?? 0;
  let word: Word | undefined;
  for (const [i, note] of notes.entries()) {
    const syllable = letters(note.syllable ?? "");
    const previous = notes[i - 1];
    // A grace note and its main note share just one syllable.
    if (syllable && (note.note !== previous?.note || note.part !== previous.part)) {
      const found = printed.indexOf(syllable, offset);
      if (found < 0) { word = undefined; continue; }
      while (boundary <= found && token < tokens.length - 1) boundary += tokens[++token].text.length;
      word = tokens[token];
      offset = found + syllable.length;
    } else if (word && lyric[word.to - 1] === "…" && note.syllable === undefined && !note.continuation) {
      // Stop at the first unwritten attack after a cue. abcjs emits an
      // empty string for an explicit * or _ under the previous word.
      word = undefined;
    }
    if (word) mapping.set(note, word);
  }
  return mapping;
}

// Compile the printed order into performance order once per song. A lyric
// pickup and its first chord need independent cursors. The same printed
// refrain can have several entries, each with its own absolute start.
export function buildFollow(song: Song, chart: Arrangement) {
  const rows: Row[] = [];
  const changes: Change[] = [];
  const passages = song.plan?.map(part => part.cues) ?? timings[song.slug];
  for (const [i, cues] of passages.entries()) {
    const base = chart.sections[i].start;
    for (const [section, line, start, ...beats] of cues) {
      const text = song.sections[section].lines[line];
      const names = Array.from(text.matchAll(/\[([^\]]+)\]/g), match => match[1]);
      // Show the incoming line when its first chord precedes the lyric.
      rows.push({ section, line, start: base + Math.min(start, beats[0] ?? start), words: new Map() });
      beats.forEach((beat, index) => {
        changes.push({ section, line, start: base + beat, index, name: names[index] });
      });
    }
  }
  for (const [i, row] of rows.entries()) {
    const end = rows[i + 1]?.start ?? chart.duration;
    const notes = chart.melody.filter(n => n.start >= row.start && n.start < end);
    row.words = matchWords(song.sections[row.section].lines[row.line], notes);
  }
  return { rows, changes };
}

// A seek, a section change and ordinary playback all resolve the same way.
export function atTime<T extends { start: number }>(items: T[], position: number): T | undefined {
  let lo = 0, hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid].start <= position) lo = mid + 1;
    else hi = mid;
  }
  return items[lo - 1];
}
