import type { buildFollow, Row } from "./follow";
import type { Song } from "./types";

export const stages = ["Learn", "Recall", "Memorize", "Perform"] as const;
export type Stage = typeof stages[number];
export const instructions: Record<Stage, string> = {
  Learn: "All chords and lyrics",
  Recall: "First chord of each line, all lyrics",
  Memorize: "First word of each line",
  Perform: "No chord or lyric cues",
};

export function firstChord(text: string) {
  return Array.from(text.matchAll(/\[([^\]]+)\]/g)).findIndex(match => match[1] !== "N.C.");
}

export function firstWordEnd(text: string) {
  return /^\s*\S+/.exec(text)?.[0].length ?? 0;
}

// Map permitted prompts to the performance clock. A single printed mark can
// stand for several passes. Only give it away if every pass allows it.
export function cueMask(song: Song, follow: ReturnType<typeof buildFollow> | undefined, stage: Stage, hint?: Row) {
  if (stage === "Learn") return undefined;
  const chords = new Set<number>();
  const lyrics = new Set<number>();
  const inHint = (section: number, line: number) => hint?.section === section && hint.line === line;
  for (const change of follow?.changes ?? []) {
    const { section, line, index } = change;
    if (inHint(section,line) || (stage === "Recall" && index === firstChord(song.sections[section].lines[line]))) {
      chords.add(change.start);
    }
  }
  for (const row of follow?.rows ?? []) {
    const text = song.sections[row.section].lines[row.line].replace(/\[[^\]]+\]/g, "");
    const limit = inHint(row.section,row.line) ? Infinity : stage === "Memorize" ? firstWordEnd(text) : 0;
    for (const [note, word] of row.words) {
      if (word.from < limit) lyrics.add(note.start);
    }
  }
  const allowed = (times: number[] | undefined, set: Set<number>) =>
    !!times?.length && times.every(time => set.has(time));
  return {
    stage, hint, chords,
    hideChord: (times?: number[]) => !allowed(times, chords),
    hideLyric: (times?: number[]) => stage !== "Recall" && !allowed(times, lyrics),
  };
}

export type CueMask = ReturnType<typeof cueMask>;

// abcjs owns the engraved SVG. Leave text and its metrics in place for
// printing and hit testing, and restore the original names on reveal.
export function maskScore(root: Element, mask: CueMask) {
  const restore: (() => void)[] = [];
  if (mask) {
    for (const element of root.querySelectorAll(".abcjs-chord, .abcjs-annotation, .abcjs-lyric tspan")) {
      const lyric = element.matches("tspan");
      const times = element.getAttribute("data-seek")?.split(",").map(Number);
      if (!(lyric ? mask.hideLyric(times) : mask.hideChord(times))) continue;
      const name = element.getAttribute("aria-label");
      const hidden = element.getAttribute("aria-hidden");
      element.setAttribute("data-masked", "true");
      if (name) element.setAttribute("aria-label", lyric ? "Jump to syllable" : "Jump to chord");
      else element.setAttribute("aria-hidden", "true");
      restore.push(() => {
        element.removeAttribute("data-masked");
        if (name) element.setAttribute("aria-label", name);
        else if (hidden !== null) element.setAttribute("aria-hidden", hidden);
        else element.removeAttribute("aria-hidden");
      });
    }
  }
  return () => restore.forEach(reset => reset());
}
