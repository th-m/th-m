import type { Song } from "../types";
import type { LineCue } from "../follow/types";

const verse = (s: number): LineCue[] => [
  [s, 0, 0, 0, 8], [s, 1, 16, 16, 24], [s, 2, 32, 32, 40, 48, 56, 60],
  [s, 3, 64, 64, 72, 80, 88], [s, 4, 96, 96, 104, 112, 120, 124],
  [s, 5, 128, 128, 136, 144, 152],
];

// The first syllable lands one eighth before the first D shape.
const chorus: LineCue[] = [
  [2, 0, 0, 1, 5, 9, 13], [2, 1, 17, 17, 21, 25, 29, 31],
  [2, 2, 32, 33, 37, 41, 45], [2, 3, 49, 49, 57, 65, 73],
];

const verseTail = [
  "[D] [F#m]",
  "[Em] [C#7] [Em] [Asus] [A]",
  "[D] [F#m] [D] [F#m]",
  "[Em] [C#7] [Em] [Asus] [A]",
  "[F#m] [G] [C] [A]",
];

export default {
  slug: "believe",
  labels: ["christmas"],
  title: "Believe",
  credit: "Glen Ballard & Alan Silvestri · The Polar Express",
  key: "E",
  capo: 2,
  meter: "4/4",
  bpm: 78,
  reference: {
    id: "3Avycrez66o",
    artist: "Josh Groban",
    note: "The Polar Express soundtrack in E. Play D shapes with capo 2. Follow the voice for the chorus pickup. The practice version keeps a steady beat and shortens the orchestral pauses.",
  },
  sections: [
    { name: "Intro", cue: "One bar per chord", lines: ["[D] [F#m] [D] [F#m]"] },
    {
      name: "Verse 1", cue: "Split Asus and A",
      lines: ["[D]Children [F#m]sleeping…", ...verseTail],
    },
    {
      name: "Chorus", cue: "Sing after both verses",
      lines: [
        "Be[D]lieve…       [Em]      [F#m]      [G]",
        "[D] [A] [Em] [G] [A]",
        "[D] [Em] [F#m] [F#7]",
        "[Bm] [Em] [A] [D]",
      ],
    },
    { name: "Turnaround", cue: "First time only", lines: ["[D] [F#m]"] },
    {
      name: "Verse 2", cue: "Return to chorus",
      lines: ["[D]Trains move [F#m]quickly…", ...verseTail],
    },
    {
      name: "Tag", cue: "After the second chorus",
      lines: ["[F#m] [G] [D] [A]", "[Em] [A] [D] [Em]", "[F#m] [G] [D] [A]", "[Em] [A] [D] [Em]", "[G] Just [D]believe…"],
    },
  ],
  rhythm: [
    { name: "Intro", bars: "D F#m D F#m", pattern: "BPPPBPPP", note: "Keep the bass even as you change shapes." },
    {
      name: "Both verses",
      bars: "D F#m D F#m Em C#7 Em Asus,A D F#m D F#m Em C#7 Em Asus,A F#m G C A",
      pattern: "BPPPBPPP",
      note: "Release the suspension on beat three of bars 8 and 16. The last four bars lead into the chorus.",
    },
    {
      name: "Chorus", bars: "D,Em F#m,G D,A Em,Em,G,A D,Em F#m,F#7 Bm Em A D",
      pattern: "D-DUD-DU",
      note: "Change every two beats through bar 6. In bar 4, play G on beat three and A on beat four. Give the last four chords a bar each.",
    },
    { name: "Turnaround", bars: "D F#m", pattern: "BPPPBPPP", note: "After the first chorus only. Leave room for the singers to breathe." },
    {
      name: "Tag", bars: "F#m,G D,A Em,A D,Em F#m,G D,A Em,A D,Em G D",
      pattern: "D-DUD-DU",
      note: "Soften each answer. Give the final G and D four beats each.",
    },
  ],
  tab: [
    {
      name: "Intro and verse · D to F♯ minor",
      note: "Count frets from the capo. Pick the open D at the start of each half-bar, then move your thumb to the sixth string for F♯ minor.",
      text: `   D                F#m
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-------2--------|-------2--------|
B|-----3-----3----|-----2-----2----|
G|---2---------2--|---2---------2--|
D|-0-------0-----0|---------------4|
A|----------------|----------------|
E|----------------|-2-------2------|`,
    },
    {
      name: "Verse · resolve the suspension",
      note: "Use your little finger for fret three on the B string. Lift it at the midpoint of the second bar to reveal the A shape underneath.",
      text: `   Em               Asus    A
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-------0--------|-------0-----0--|
B|-----0-----0----|-----3-----2----|
G|---0---------0--|---2---------2--|
D|---------------2|---------------2|
A|----------------|-0-------0------|
E|-0-------0------|----------------|`,
    },
    {
      name: "Chorus · first four changes",
      note: "Pinch the bass and the top three strings on beats one and three. Use a light brush in between.",
      text: `   D       Em       F#m     G
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-2---2---0---0--|-2---2---3---3--|
B|-3---3---0---0--|-2---2---0---0--|
G|-2---2---0---0--|-2---2---0---0--|
D|-0--------------|----------------|
A|----------------|----------------|
E|---------0------|-2-------3------|`,
    },
  ],
  scoreNote: "Entry words mark each part. The piano plays the tune in E. The chord names show guitar shapes relative to capo 2. Sing verse 1, chorus, turnaround, verse 2, chorus and tag.",
  score: [
    {
      name: "Both verses",
      abc: `X:1
M:4/4
L:1/8
K:E
"D"E3 B-B4 | "F#m"D3 B-B4 | "D"E2 FG2 B,3 | "F#m"D3 B,-B,4 |
w:1.~Chil-dren _ sleep-ing…
w:2.~Trains move _ quick-ly…
"Em"z4 F3 B, | "C#7"D3 ^A,-A,4 | "Em"z3 B, F3/2G/2-GA | "Asus"G3 F-"A"F4 |
"D"E3 B-B4 | "F#m"D3 B-B4 | "D"E2 FG3 B,D- | "F#m"D8 |
"Em"z3 B,F3 B, | "C#7"D3 ^A,-A,4 | "Em"z4 F3/2G/2-GA | "Asus"G3 F-"A"F4 |
"F#m"G/2 B B/2-B B/2 B/2-B B B c | "G"E6 z3/2 B,/2 |
"C"A A/2 A/2-A A/2 A/2-A G F E/2 F/2 | "A"F6 z ||`,
    },
    {
      name: "Chorus · pickup on the last eighth",
      abc: `X:2
M:4/4
L:1/8
K:E
G | "D"B B B G/2 B/2-"Em"B B B/2 G3/2 | "F#m"B B/2 B/2-B/2 d e/2-"G"e d B/2 A3/2 |
w:Be-lieve…
"D"G G G F/2 G/2 "A"F2 E F | "Em"G3/2 A/2 G A/2 G/2-"G"G2 "A"z G |
"D"B B B G/2 B/2-"Em"B B B/2 G G/2 | "F#m"B B B d/2 e/2-"F#7"e3 d |
"Bm"e6 z2 | "Em"c d/2 e/2-e f c3/2 d/2-d e- | "A"e4 g f e2- | "D"e d e6 ||`,
    },
    {
      name: "Tag · last time only",
      abc: `X:3
M:4/4
L:1/8
K:E
"F#m"z4 "G"g f e2- | "D"e d e2-"A"e4 | "Em"z4 "A"g f e2- | "D"e d e2-"Em"e4 |
"F#m"z4 "G"c B c2- | "D"c G G2-"A"G4 | "Em"z4 "A"B3 G | "D"B4-"Em"B4 |
"G"z6 F2- | "D"F E E6 |]
w:Just _ be-lieve…`,
    },
  ],
  plan: [
    { name: "Intro", rhythm: [0], cues: [[0, 0, 0, 0, 8, 16, 24]] },
    { name: "Verse 1", score: 0, rhythm: [1], cues: verse(1) },
    { name: "Chorus", score: 1, rhythm: [2], cues: chorus },
    { name: "Turnaround", rhythm: [3], cues: [[3, 0, 0, 0, 8]] },
    { name: "Verse 2", score: 0, rhythm: [1], cues: verse(4) },
    { name: "Final chorus", score: 1, rhythm: [2], cues: chorus },
    { name: "Tag", score: 2, rhythm: [4], cues: [
      [5, 0, 0, 0, 4, 8, 12], [5, 1, 16, 16, 20, 24, 28],
      [5, 2, 32, 32, 36, 40, 44], [5, 3, 48, 48, 52, 56, 60], [5, 4, 64, 64, 72],
    ] },
  ],
} satisfies Song;
