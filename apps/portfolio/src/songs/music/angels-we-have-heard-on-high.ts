import type { Song } from "../types";

// Each descending run in the refrain lasts two beats. The fourth bar of
// each "Gloria" lands on A before the syllables start moving again.
const plan = [0, 2, 3].flatMap((section, i): NonNullable<Song["plan"]> => [
  {
    name: `Verse ${i + 1}`, score: 0, rhythm: [0],
    cues: [
      [section, 0, 0, 0, 8, 12],
      [section, 1, 16, 16, 24, 28],
      [section, 2, 32, 32, 40, 44],
      [section, 3, 48, 48, 56, 60],
    ],
  },
  {
    name: `Refrain ${i + 1}`, score: 1, rhythm: [1, 2],
    cues: [
      [1, 0, 0, 0, 4, 8, 12, 16, 20, 24],
      [1, 1, 32, 32, 34, 36, 38, 40, 44],
      [1, 2, 48, 48, 52, 56, 60, 64, 68, 72],
      [1, 3, 80, 80, 82, 84, 86, 88, 92, 96],
    ],
  },
]);

export default {
  slug: "angels-we-have-heard-on-high",
  labels: ["christmas"],
  title: "Angels We Have Heard on High",
  credit: "Traditional French carol · English words by James Chadwick",
  key: "D",
  capo: 0,
  meter: "4/4",
  bpm: 120,
  reference: {
    id: "icaDOzdwx0A",
    artist: "Christopher French",
    note: "Piano and voice in D at 120 BPM. Sing all three verses, returning to the refrain after each one.",
  },
  sections: [
    {
      name: "Verse 1",
      lines: [
        "[D]Angels we have [A7]heard on [D]high,",
        "[D]Sweetly singing [A7]o’er the [D]plains,",
        "[D]And the mountains [A7]in re[D]ply",
        "[D]Echoing their [A7]joyous [D]strains.",
      ],
    },
    {
      name: "Refrain",
      cue: "After each verse",
      lines: [
        "[D]Glo[Bm7]—[Em]—[A7]—[D]—[G]—[A]ria,",
        "[D]In [A]ex[D]cel[G]sis [D]De[A]o!",
        "[D]Glo[Bm7]—[Em]—[A7]—[D]—[G]—[A]ria,",
        "[D]In [A]ex[D]cel[G]sis [D]De[A]—[D]o!",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "[D]Shepherds, why this [A7]jubi[D]lee?",
        "[D]Why your joyous [A7]strains pro[D]long?",
        "[D]What the gladsome [A7]tidings [D]be",
        "[D]Which inspire your [A7]heav’nly [D]song?",
      ],
    },
    {
      name: "Verse 3",
      lines: [
        "[D]Come to Bethle[A7]hem and [D]see",
        "[D]Him whose birth the [A7]angels [D]sing.",
        "[D]Come, adore on [A7]bended [D]knee,",
        "[D]Christ the Lord, the [A7]newborn [D]King!",
      ],
    },
  ],
  rhythm: [
    {
      name: "Verses",
      bars: "D A7,D D A7,D D A7,D D A7,D",
      pattern: "B-D-B-DU",
      note: "Play the bass on beats one and three. Move from A7 to D on beat three of each even bar.",
    },
    {
      name: "Refrain · first line",
      bars: "D,Bm7 Em,A7 D,G A D,A,D,G D,A",
      pattern: "D-D-D-D-",
      note: "Take two beats per chord through the first three bars, then a full bar on A. Change chords on every beat of bar five.",
    },
    {
      name: "Refrain · second line",
      bars: "D,Bm7 Em,A7 D,G A D,A,D,G D,A D",
      pattern: "D-D-D-D-",
      note: "Repeat the descent and resolve to D for the extra bar. On the final pass, let that D ring.",
    },
  ],
  tab: [
    {
      name: "Verse · first two bars",
      note: "Alternate the open D and A strings with gentle pinches. Return to D halfway through the second measure.",
      text: `   D                A7      D
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-----2-------2-2|-----0-------2-2|
B|-----3-------3--|-----2-------3--|
G|-----2-------2--|-----0-------2--|
D|-0--------------|---------0------|
A|---------0------|-0--------------|
E|----------------|----------------|`,
    },
    {
      name: "Refrain · moving bass",
      note: "Let the bass lead each change. Move from the open D string to B at fret two on the A string, then to low E and open A.",
      text: `   D       Bm7      Em      A7
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-----2-------2--|-----0-------0--|
B|-----3-------3--|-----0-------2--|
G|-----2-------2--|-----0-------0--|
D|-0--------------|----------------|
A|---------2------|---------0------|
E|----------------|-0--------------|`,
    },
    {
      name: "Refrain · final cadence",
      note: "Pinch the top three strings on the four quick changes, then add the bass under the longer notes. Hold the final D.",
      text: `   D   A   D   G    D       A        D
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-2---0---2---3--|-2-------0------|-2--------------|
B|-3---2---3---0--|-3-------2------|-3--------------|
G|-2---2---2---0--|-2-------2------|-2--------------|
D|----------------|-0--------------|-0--------------|
A|----------------|---------0------|----------------|
E|----------------|----------------|----------------|`,
    },
  ],
  scoreNote: "Three verses share one tune. Sing the refrain after every verse. Take a breath between the two long runs on “Gloria.”",
  score: [
    {
      name: "Verses 1–3",
      abc: `X:1
M:4/4
L:1/8
K:D
"D"F2 F2 F2 A2 | "A7"A3 G "D"F4 | "D"F2 F2 F2 A2 | "A7"F3 E "D"D4 |
w:1.~An-gels we have heard on high, Sweet-ly sing-ing o’er the plains,
w:2.~Shep-herds, why this ju-bi-lee? Why your joy-ous strains pro-long?
w:3.~Come to Beth-le-hem and see Him whose birth the an-gels sing.
"D"F2 F>E F2 FA | "A7"A3 G "D"F4 | "D"F2 F>E F2 FA | "A7"F3 E "D"D4 |]
w:And the * moun-tains * in re-ply Ech-o-*ing their * joy-ous strains.
w:What the * glad-some * tid-ings be Which in-*spire your * heav’n-ly song?
w:Come, a-*dore on * bend-ed knee, Christ the * Lord, the * new-born King!`,
    },
    {
      name: "Refrain",
      abc: `X:2
M:4/4
L:1/8
K:D
"D"A4 "Bm7"BAGF | "Em"G4 "A7"AGFE | "D"F4 "G"GFED | "A"E3 A, A,4 |
w:Glo-* * * * * * * * * * * * * * * ri-a,
"D"D2 "A"E2 "D"F2 "G"G2 | "D"F4 "A"E4 |
w:In ex-cel-sis De-o!
"D"A4 "Bm7"BAGF | "Em"G4 "A7"AGFE | "D"F4 "G"GFED | "A"E3 A, A,4 |
w:Glo-* * * * * * * * * * * * * * * ri-a,
"D"D2 "A"E2 "D"F2 "G"G2 | "D"F4 "A"E4 | "D"D8 |]
w:In ex-cel-sis De-*o!`,
    },
  ],
  plan,
} satisfies Song;
