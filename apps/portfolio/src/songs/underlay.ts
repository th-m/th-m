import { buildArrangement } from "./arrangement";
import type { LineCue } from "./follow/types";
import { phrasing } from "./lyricPhrases";
import type { Song } from "./types";

// Only text is accepted. Never copy user input into ABC instructions or
// recognize bracketed chord symbols as part of a lyric.
function tokens(text: string) {
  return text
    .replace(/^\s*(?:\[.*?\]|(?:verse|refrain|chorus|tag|ending|intro)\s*\d*:?|\d+[.)])\s*$/gim, "")
    .replace(/\[[^\]\n]+\]/g, "")
    .replace(/[-‐‑]/g, "‑")
    .match(/[a-zA-Z]+(?:[’'‑][a-zA-Z]+)*[.,!?]*/g) ?? [];
}

const plain = (word: string) => word.toLowerCase().replace(/[^a-z]/g, "");
const size = (rows: string[]) => rows.join("").replaceAll(" ", "").length;

function parts(song: Song, text: string) {
  const layout = phrasing[song.slug];
  const rows = { ...layout.rows };
  const words = tokens(text);
  const count = (order: number[]) => order.reduce((sum, section) => sum + size(rows[section]), 0);
  // The recorded spelling song also circulates with an extra syllable at H.
  if (song.slug === "c-h-r-i-s-t-m-a-s" && layout.orders.some(o => words.length === count(o) + 1)) {
    rows[1] = [...rows[1]];
    rows[1][1] = "11122112";
    const [first, ...rest] = song.score;
    song = { ...song, score: [{ ...first, abc: first.abc.replace('"G"G4 D2 D2', '"G"G2 G2 D2 D2') }, ...rest] };
  }
  if (song.slug === "c-h-r-i-s-t-m-a-s") {
    // Split the held bass-register note for the last word before the S.
    const [first, second, last] = song.score;
    song = { ...song, score: [first, { ...second, abc: second.abc.replace("C2 C2 B,4", "C2 C2 B,2 B,2") }, last] };
  }
  const order = layout.orders.find(o => count(o) === words.length);
  if (!order) {
    const sizes = layout.orders[0].map(s => song.sections[s].name + " (" + size(rows[s]) + ")");
    throw new Error("Found " + words.length + " words. Check the order and word counts for " + sizes.join(", ") + ". Leave out repeated sections.");
  }
  const sections: Record<number, string[]> = {};
  let cursor = 0;
  for (const section of order) {
    const block = words.slice(cursor, cursor + size(rows[section]));
    cursor += block.length;
    if (sections[section] && plain(sections[section].join(" ")) !== plain(block.join(" "))) {
      throw new Error("The repeated words differ. Include " + song.sections[section].name + " just once.");
    }
    sections[section] = block;
  }
  if (song.slug === "silver-bells") sections[5] = [...sections[2]];
  if (song.slug === "c-h-r-i-s-t-m-a-s") sections[3] ??= sections[2].slice(-size(rows[3]));
  return { song, rows, sections, splits: layout.splits };
}

// Apply a private copy to the same vocal notes and rhythm clock as the
// published edition. Leave the catalog and all instrumental cues untouched.
export function alignLyrics(original: Song, text: string): Song {
  const { song, rows, sections: words, splits } = parts(original, text);
  const chart = buildArrangement(song);
  const sections = song.sections.map(section => ({ ...section, lines: [...section.lines] }));
  const staves = song.score.map((): string[][][] => []);
  const seen = new Map<number, LineCue[]>();
  const plan = song.plan!.map((pass, i) => {
    if (pass.score === undefined) return pass;
    const first = pass.cues[0][0];
    const repeat = seen.get(first);
    if (repeat) return { ...pass, cues: repeat };
    const { start, end } = chart.sections[i];
    const staff = staves[pass.score];
    const verse = staff[0]?.length ?? 0;
    const cues: LineCue[] = [];
    seen.set(first, cues);
    for (const [j, [section, line, onset, ...beats]] of pass.cues.entries()) {
      if (line === 0) sections[section].lines = [];
      const pattern = rows[section][line];
      const next = pass.cues[j + 1];
      const notes = chart.melody.filter(note => note.start >= start + onset &&
        note.start < (next ? start + next[2] : end));
      const symbols = song.sections[section].lines[line].match(/\[[^\]]+\]/g)!;
      let n = 0;
      let chord = 0;
      for (const phrase of pattern.split(" ")) {
        const output = sections[section].lines;
        const cue: LineCue = [section, output.length, n ? notes[n].start - start : onset];
        const printed: string[] = [];
        for (const digit of phrase) {
          const count = Number(digit);
          const word = words[section].shift()!;
          const until = notes[n + count]?.start ?? Infinity;
          let label = word;
          let inserted = 0;
          // A change over a rest belongs before the next attack. A change
          // during a held note remains on that word, even across a barline.
          const last = notes[n + count - 1];
          const boundary = n + count === notes.length ? Infinity : Math.min(until, last.start + last.duration);
          while (chord < beats.length && start + beats[chord] < boundary) {
            const cut = splits?.[[section, line, chord].join(".")];
            const offset = cut ?? (inserted ? word.length : 0);
            const pos = Math.min(word.length, offset) + inserted;
            label = label.slice(0, pos) + symbols[chord] + label.slice(pos);
            inserted += symbols[chord].length;
            cue.push(beats[chord++]);
          }
          printed.push(label);
          for (let k = 0; k < count; k++) {
            const note = notes[n++];
            // The two Silver Bells choruses are printed separately on the
            // chord chart but share the same lyric line on one staff.
            if (song.slug !== "silver-bells" || section !== 5) {
              const system = staff[note.system!] ??= [];
              (system[verse] ??= []).push(k ? "*" : word);
            }
          }
        }
        cues.push(cue);
        output.push(printed.join(" "));
      }
    }
    return { ...pass, cues };
  });
  const score = song.score.map((part, i) => {
    let system = 0;
    const abc = part.abc.split("\n").filter(line => !line.startsWith("w:")).flatMap(line =>
      line.includes("|") ? [line, ...staves[i][system++].map(row => "w:" + row.join(" "))] : [line],
    ).join("\n");
    return { ...part, abc };
  });
  return { ...song, sections, plan, score, scoreNote: "Your lyrics · " + song.scoreNote
    .replace(/ with (entry|entrance) (words|cues)/i, "").replace(" and entry cues", "")
    .replace("Entry words mark each part. ", "").replace("Follow the letter cues on the second staff. ", "") };
}
