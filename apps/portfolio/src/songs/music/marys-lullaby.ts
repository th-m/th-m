import type { Song } from "../types";
import type { LineCue } from "../follow/types";

// The pickup occupies the last beat of the preceding bar on each return.
const verse = (section: number): LineCue[] => [
  [section, 0, 0, 2, 10],
  [section, 1, 16, 18, 26],
  [section, 2, 32, 34, 42, 50, 58],
  [section, 3, 64, 66, 74, 82, 90],
];

export default {
  slug: "marys-lullaby",
  labels: ["christmas"],
  title: "Mary’s Lullaby",
  credit: "German folk tune · Jan Underwood Pinborough · Children’s Songbook 44",
  key: "E♭",
  capo: 1,
  meter: "4/4",
  bpm: 76,
  reference: {
    id: "rP_Y0HmXOY0",
    artist: "LDS Primary Songs Sing Along",
    note: "Use the lower vocal line when the descant enters. Count three beats before the pair of eighth notes that begins each verse.",
  },
  sections: [
    { name: "Verse 1", cue: "Enter on beat four", lines: [
      "Lulla[D]by, lullaby, my [Em]little one…",
      "[A] [D]",
      "[D] [Em] [A7] [D]",
      "[D] [G] [Em] [A7]",
    ] },
    { name: "Refrain", cue: "After both verses", lines: [
      "Lulla[D]by… [Em]",
      "[A7] [D]",
    ] },
    { name: "Verse 2", cue: "Back to the refrain", lines: [
      "Thy [D]gentle head… [Em]",
      "[A] [D]",
      "[D] [Em] [A7] [D]",
      "[D] [G] [Em] [A7]",
    ] },
  ],
  rhythm: [
    { name: "Both verses · opening", bars: "D Em A D D Em A7 D", pattern: "BPPPBPPP",
      note: "One bar per shape. Keep the right hand moving as the voice takes its pickup on four." },
    { name: "Both verses · high phrase", bars: "D G Em A7", pattern: "B-P-B-P-",
      note: "Leave space for the high voice. Count the two eighth notes into the refrain over A7." },
    { name: "Refrain", bars: "D Em A7 D", pattern: "BPPPBPPP",
      note: "Return to the rolling figure. After verse two, let the final D ring." },
  ],
  tab: [
    {
      name: "Verse · rocking eighths",
      note: "Move only the thumb to the sixth string when Em arrives. Let each treble string ring until the harmony changes.",
      text: `   D                Em
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-------2--------|-------0--------|
B|-----3-------3--|-----0-------0--|
G|---2-------2---2|---0-------0---0|
D|-0-------0------|----------------|
A|----------------|----------------|
E|----------------|-0-------0------|`,
    },
    {
      name: "High phrase · two gentle pinches",
      note: "Play the thumb alone on one and three. Pinch just the three highest strings on two and four.",
      text: `   Em               A7
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-----0-------0--|-----0-------0--|
B|-----0-------0--|-----2-------2--|
G|-----0-------0--|-----0-------0--|
D|---------2------|----------------|
A|----------------|-0-------0------|
E|-0--------------|----------------|`,
    },
  ],
  scoreNote: "Children’s Songbook 44 · Main melody and entry cues. The staff sounds in E♭. Use D shapes at capo 1 and sing the refrain after each verse.",
  score: [
    {
      name: "Verses 1 and 2",
      abc: `X:1
M:4/4
L:1/8
K:Eb
B A | "Eb"G2 B A G2 B2 | "Fm"c B A G A2 A G | "Bb"F2 F2 B3 A | "Eb"G6 B A |
w:Lul-la-by, lul-la-by, my lit- * tle * one…
w:Thy * gen-tle * head… * * * * * *
"Eb"G2 B A G2 B2 | "Fm"c B A G A2 A G | "Bb7"F2 c2 B2 D2 | "Eb"E6 E G |
"Eb"B3 G E2 e2 | "Ab"c3 B A2 A G | "Fm"F3 E D2 c2 | "Bb7"B3 A G2 |]`,
    },
    {
      name: "Refrain",
      abc: `X:2
M:4/4
L:1/8
K:Eb
B A | "Eb"G2 B A G2 B2 | "Fm"c B A G A2 A G | "Bb7"F2 c2 B2 D2 | "Eb"E6 |]
w:Lul-la-by…`,
    },
  ],
  plan: [
    { name: "Verse 1", score: 0, rhythm: [0, 1], cues: verse(0) },
    { name: "Refrain 1", score: 1, rhythm: [2], cues: [[1, 0, 0, 2, 10], [1, 1, 16, 18, 26]] },
    { name: "Verse 2", score: 0, rhythm: [0, 1], cues: verse(2) },
    { name: "Refrain 2", score: 1, rhythm: [2], cues: [[1, 0, 0, 2, 10], [1, 1, 16, 18, 26]] },
  ],
} satisfies Song;
