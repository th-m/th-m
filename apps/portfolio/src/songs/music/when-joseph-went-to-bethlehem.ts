import type { Song } from "../types";
import type { LineCue } from "../follow/types";

const longVerse = (section: number): LineCue[] => [
  [section, 0, 0, 2, 8],
  [section, 1, 10, 10, 16, 18, 26],
  [section, 2, 32, 34, 42, 46, 50, 54, 58],
  [section, 3, 64, 66, 72, 74, 78, 82, 90],
  [section, 4, 96, 98, 106, 110, 114, 118, 122],
];

export default {
  slug: "when-joseph-went-to-bethlehem",
  labels: ["christmas"],
  title: "When Joseph Went to Bethlehem",
  credit: "Bessie Saunders Spencer · I. Reed Payne · Children’s Songbook 38",
  key: "F",
  capo: 3,
  meter: "4/4",
  bpm: 108,
  reference: {
    id: "BVRDlXTLbf4",
    artist: "Janine Clayson",
    note: "Listen for the single pickup before each verse. The last verse has only eight measures and a different opening harmony.",
  },
  sections: [
    { name: "Verse 1", cue: "Pickup on four", lines: [
      "When [D]Joseph went [A]to…",
      "[D] [A7] [D] [A7]",
      "[D] [C#m7b5] [F#7] [Bm] [E7] [A7]",
      "[D] [F#7] [Bm] [F#7] [D] [A7]",
      "[D] [C#m7b5] [F#7] [Bm] [A7] [D]",
    ] },
    { name: "Verse 2", cue: "Same sixteen bars", lines: [
      "I [D]think there… [A]",
      "[D] [A7] [D] [A7]",
      "[D] [C#m7b5] [F#7] [Bm] [E7] [A7]",
      "[D] [F#7] [Bm] [F#7] [D] [A7]",
      "[D] [C#m7b5] [F#7] [Bm] [A7] [D]",
    ] },
    { name: "Verse 3", cue: "Softer · eight bars", lines: [
      "And [D]close be[G]side…",
      "[D] [A7] [D] [Bm] [Em] [A7]",
      "[D] [C#m7b5] [F#7] [Bm] [A7] [D]",
    ] },
  ],
  rhythm: [
    { name: "Verses 1 and 2 · first eight bars", bars: "D,D,D,A D,D,D,A7 D A7 D C#m7b5,F#7 Bm,E7 A7", pattern: "B-P-D-P-",
      note: "Change on beat four of bars one and two. From bar six, split the bar evenly between the two shapes." },
    { name: "Verses 1 and 2 · next eight bars", bars: "D,D,D,F#7 Bm,F#7 D A7 D C#m7b5,F#7 Bm,A7 D", pattern: "B-P-D-P-",
      note: "F#7 arrives on beat four of the first bar. Give the next verse its pickup over the last beat of D." },
    { name: "Verse 3", bars: "D,G D,A7 D,Bm Em,A7 D C#m7b5,F#7 Bm,A7 D", pattern: "B-P-B-P-",
      note: "Two beats per chord in the first four bars. Release the final pinch and let the bass note ring." },
  ],
  tab: [
    {
      name: "Opening · two quick changes",
      note: "Use the little finger for the high D shape if it makes the shift easier. Change bass strings on beat four of both bars.",
      text: `   D           A    D           A7
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-----2---2---0--|-----2---2---0--|
B|-----3---3---2--|-----3---3---2--|
G|-----2---2---2--|-----2---2---0--|
D|-0--------------|-0--------------|
A|-------------0--|-------------0--|
E|----------------|----------------|`,
    },
    {
      name: "Cadence · descending to B minor",
      note: "Pick the fifth string at fret four, then the low F# on beat three. Let the index finger stay at fret two for Bm.",
      text: `   C#m7b5  F#7      Bm      A7
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-------------2--|-----2-------0--|
B|-----0-------2--|-----3-------2--|
G|-----0-------3--|-----4-------0--|
D|-----2-------2--|----------------|
A|-4--------------|-2-------0------|
E|---------2------|----------------|`,
    },
  ],
  scoreNote: "Children’s Songbook 38 · Vocal line in F with entry cues. The guitar chart uses D shapes at capo 3. Sing verses one and two on the longer staff, then move to the short final verse.",
  score: [
    {
      name: "Verses 1 and 2",
      abc: `X:1
M:4/4
L:1/4
K:F
C | "F"F F F "C"G | "F"A A A "C7"B | "F"c c c d | "C7"B3 c |
w:When Jo-seph went to…
w:I think there… * *
"F"A A A B | "Em7b5"G G "A7"G A | "Dm"F G "G7"A F | "C7"G3 C |
"F"F F F "A7"G | "Dm"A A "A7"A B | "F"c c c d | "C7"B3 c |
"F"A A A B | "Em7b5"G G "A7"G A | "Dm"F G "C7"F F | "F"F3 |]`,
    },
    {
      name: "Verse 3",
      abc: `X:2
M:4/4
L:1/4
K:F
C | "F"F F "Bb"F G | "F"A A "C7"A B | "F"c c "Dm"c d | "Gm"B2- "C7"B c |
w:And close be-side…
"F"A A A B | "Em7b5"G G "A7"G A | "Dm"F G "C7"F F | "F"F3 |]`,
    },
  ],
  plan: [
    { name: "Verse 1", score: 0, rhythm: [0, 1], cues: longVerse(0) },
    { name: "Verse 2", score: 0, rhythm: [0, 1], cues: longVerse(1) },
    { name: "Verse 3", score: 1, rhythm: [2], cues: [
      [2, 0, 0, 2, 6],
      [2, 1, 10, 10, 14, 18, 22, 26, 30],
      [2, 2, 32, 34, 42, 46, 50, 54, 58],
    ] },
  ],
} satisfies Song;
