import type { LineCue } from "./follow/types";

export type SongLabel = "christmas";

export interface Song {
  slug: string;
  labels?: SongLabel[];
  title: string;
  credit: string;
  key: string; // sounding key
  capo: number;
  meter: string;
  bpm: number;
  pulse?: string;
  reference: { id: string; artist: string; note: string; start?: number }; // YouTube id and optional start in seconds
  sections: { name: string; lines: string[]; cue?: string }[]; // [D]word [A7]word, only chords "[D] [A7]"
  rhythm: { name: string; cueFreeName?: string; bars: string; pattern: string; note?: string }[];
  // Bars separated by spaces; comma splits a bar equally, e.g. "G G D,Em C". Pattern per bar is eighth-note grid e.g. "D-DU-UDU", D down U up B bass P pluck X mute - hold . rest
  tab: { name: string; text: string; note: string }[]; // six-string ASCII tab, high e first
  scoreNote: string;
  score: { name: string; cueFreeName?: string; abc: string }[]; // abcjs standalone ABC including M: L: K: and w: lyrics, no title
  // Each pass can reuse printed staves, rhythm rows and lines. A passage
  // without a vocal staff plays just the guitar.
  plan?: { name: string; score?: number; rhythm: number[]; cues: LineCue[] }[];
}
