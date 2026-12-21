import type { Song } from "../types";
import type { LineCue } from "../follow/types";

// One ten-bar strain. The little D7 in the opening bar lands on beat three.
const strain = [
  [1, 0, 0, 0, 4, 6],
  [1, 1, 12, 12, 18],
  [2, 0, 24, 24, 30, 36, 42],
  [2, 1, 46, 48, 54],
] satisfies LineCue[];

export default {
  slug: "christmas-bells",
  labels: ["christmas"],
  title: "Christmas Bells",
  credit: "A. Laurence Lyon · Children’s Songbook 54",
  key: "G",
  capo: 0,
  meter: "3/4",
  bpm: 76,
  reference: {
    id: "DACAyGVF-ic",
    artist: "LDS Primary Songs Sing Along",
    note: "Follow the lower tune first. On the repeat, a second group can ring the descant starting one bar after the singers. The guitar example under Tabs isolates that part.",
  },
  sections: [
    { name: "Intro", cue: "Count two bars of three", lines: ["[G] [D7] [G]"] },
    { name: "Opening", cue: "Voices on beat one", lines: [
      "[G]Christmas [D7]bells are [G]ringing.",
      "[D7] [G]",
    ] },
    { name: "Answer", cue: "Repeat from Opening once", lines: [
      "[D7]Jesus is [C]born in [D7]Bethle[G]hem…",
      "[D7] [G]",
    ] },
  ],
  rhythm: [
    { name: "Intro", bars: "G,G,D7 G", pattern: "B-P-P-", note: "Play once. Give the singers a clear downbeat after the second bar." },
    { name: "Opening", bars: "G,G,D7 G D7 G", pattern: "B-P-P-", note: "Change to D7 for beat three in bar one. Bells can enter at the next G." },
    { name: "Answer", bars: "D7 C D7 G D7 G", pattern: "B-D-D-", note: "Brush softly beneath the high part. Repeat the opening and answer, then hold the last G." },
  ],
  tab: [
    {
      name: "Intro and first two bars",
      note: "Play this once for the introduction and again as the children start. Pinch the upper strings on beats two and three.",
      text: `   G       D7   G
   1 & 2 & 3 &  1 & 2 & 3 &
e|-----3---2--|-----3---3--|
B|-----0---1--|-----0---0--|
G|-----0---2--|-----0---0--|
D|---------0--|------------|
A|------------|------------|
E|-3----------|-3----------|`,
    },
    {
      name: "Answer · D7 into C",
      note: "Start with the open D. Move the bass to the fifth string on the second downbeat, keeping your first finger on B string fret one.",
      text: `   D7           C
   1 & 2 & 3 &  1 & 2 & 3 &
e|-------2----|-------0----|
B|-----1---1--|-----1---1--|
G|---2-------2|---0-------0|
D|-0----------|------------|
A|------------|-3----------|
E|------------|------------|`,
    },
    {
      name: "Optional bell descant",
      note: "Count one silent bar. This guide plays the upper part one octave down on guitar. For bells use G4, A4, B4, C5, D5 and E5.",
      text: `   Rest         G            D7           G
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|------------|------------|------------|------------|
B|------------|-------0-3--|-3-------1--|-0-------3--|
G|------------|-0----------|------------|------------|
D|------------|------------|------------|------------|
A|------------|------------|------------|------------|
E|------------|------------|------------|------------|

   D7           C            D7
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|-0----------|------------|------------|
B|-----3-----1|-0-------0--|-----3-----1|
G|------------|------------|-2----------|
D|------------|------------|------------|
A|------------|------------|------------|
E|------------|------------|------------|

   G            D7           G
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|------------|------------|------------|
B|-0-----1-3--|-3---1-----3|-0----------|
G|------------|------------|-------2-0--|
D|------------|------------|------------|
A|------------|------------|------------|
E|------------|------------|------------|`,
    },
  ],
  scoreNote: "Children’s Songbook 54 · Main tune with entrance cues. Sing twice after the two-bar introduction. Add the optional bell line from Tabs on the second pass.",
  score: [{
    name: "Main tune · both passes",
    abc: `X:1
M:3/4
L:1/8
K:G
"G"B2 B2 "D7"A B | "G"G2 D4 | "D7"G2 F G A F | "G"G3/2 D/2 D4 |
w:Christ-mas bells are ring-ing.
"D7"G2 F G A F | "C"(G2 E3) C | "D7"(D2 E2) F2 | "G"G4 G2 |
w:Je-sus * is * born _ in Beth- _ le-hem…
"D7"(D2 E2) F2 | "G"!fermata!G6 |]`,
  }],
  plan: [
    { name: "Intro", rhythm: [0], cues: [[0, 0, 0, 0, 4, 6]] },
    { name: "Voices", score: 0, rhythm: [1, 2], cues: strain },
    { name: "Voices with bells", score: 0, rhythm: [1, 2], cues: strain },
  ],
} satisfies Song;
