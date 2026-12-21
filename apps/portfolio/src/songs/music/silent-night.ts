import type { Song } from "../types";

export default {
  slug: "silent-night",
  labels: ["christmas"],
  title: "Silent Night",
  credit: "Franz Xaver Gruber · Joseph Mohr · John Freeman Young",
  key: "G",
  capo: 0,
  meter: "3/4",
  bpm: 80,
  reference: {
    id: "9md-uogYlRM",
    artist: "Andy Tallent",
    note: "Instrumental piano in G. Sing the first verse after the four-bar intro, around 0:11. The piano moves at about 85 BPM. Follow its pauses between verses.",
  },
  sections: [
    {
      name: "Verse 1",
      lines: [
        "[G]Silent night, holy night,",
        "[D7]All is calm, [G]all is bright.",
        "[C]Round yon Virgin, [G]Mother and Child,",
        "[C]Holy infant so [G]tender and mild,",
        "[D7]Sleep in heavenly [G]peace,",
        "Sleep in [D7]heavenly [G]peace.",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "[G]Silent night, holy night,",
        "[D7]Shepherds quake [G]at the sight.",
        "[C]Glories stream from [G]heaven afar,",
        "[C]Heavenly hosts sing [G]Alleluia!",
        "[D7]Christ the Savior is [G]born,",
        "[G]Christ the [D7]Savior is [G]born.",
      ],
    },
    {
      name: "Verse 3",
      lines: [
        "[G]Silent night, holy night,",
        "[D7]Son of God, [G]love’s pure light.",
        "[C]Radiant beams from [G]Thy holy face,",
        "[C]With the dawn of [G]redeeming grace,",
        "[D7]Jesus Lord, at Thy [G]birth,",
        "Jesus [D7]Lord, at Thy [G]birth.",
      ],
    },
  ],
  rhythm: [
    { name: "Opening", bars: "G G G G D7 D7 G G", pattern: "D-DUDU", note: "Use this 24-bar form for all three verses. Brush lightly on each upstroke." },
    { name: "Middle", bars: "C C G G C C G G", pattern: "D-DUDU", note: "Lean into beat one at each change to C." },
    { name: "Closing lines", bars: "D7 D7 G G G D7 G G", pattern: "D-DUDU", note: "On the last verse let the final G ring." },
  ],
  tab: [
    {
      name: "Opening · rolling bass",
      note: "Pick G with the thumb, then let the upper strings ring. Alternate the low G and open D for the first four measures.",
      text: `   G            G
   1 & 2 & 3 &  1 & 2 & 3 &
e|-------3----|-------3----|
B|-----0---0--|-----0---0--|
G|---0-------0|---0-------0|
D|------------|-0----------|
A|------------|------------|
E|-3----------|------------|`,
    },
    {
      name: "Middle · C to G",
      note: "Play each measure twice. Keep the third finger close to the bass strings for the change from C to G.",
      text: `   C            G
   1 & 2 & 3 &  1 & 2 & 3 &
e|-------0----|-------3----|
B|-----1---1--|-----0---0--|
G|---0-------0|---0-------0|
D|------------|------------|
A|-3----------|------------|
E|------------|-3----------|`,
    },
    {
      name: "Final three bars",
      note: "Let the D7 resolve softly. Pinch the bass and treble together on the first beat of the last bar and sustain.",
      text: `   D7           G            G
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|-------2----|-------3----|-3----------|
B|-----1---1--|-----0---0--|-0----------|
G|---2-------2|---0-------0|-0----------|
D|-0----------|------------|------------|
A|------------|------------|------------|
E|------------|-3----------|-3----------|`,
    },
  ],
  scoreNote: "Piano only. Sing the traditional melody in G and follow the piano for the pauses between verses.",
  score: [
    {
      name: "Verses 1–3 · traditional melody over piano",
      abc: `X:1
M:3/4
L:1/8
K:G
"G"(D3 E) D2 | B,6 | (D3 E) D2 | B,6 |
w:1.~Si-*lent night, ho-*ly night,
w:2.~Si-*lent night, ho-*ly night,
w:3.~Si-*lent night, ho-*ly night,
"D7"A4 A2 | F6 | "G"G4 G2 | D6 |
w:All is calm, all is bright.
w:Shep-herds quake at the sight.
w:Son of God, love’s pure light.
"C"E4 E2 | G3 F E2 | "G"D3 E D2 | B,6 |
w:Round yon Vir-*gin, Moth-er and Child,
w:Glo-ries stream * from heav-en a-far,
w:Ra-di-ant beams from Thy ho-ly face,
"C"E4 E2 | G3 F E2 | "G"D3 E D2 | B,6 |
w:Ho-ly in-fant so ten-der and mild,
w:Heav-en-ly hosts sing Al-le-lu-ia!
w:With the dawn * of re-deem-ing grace,
"D7"A4 A2 | c3 A F2 | "G"(G6 | B6) |
w:Sleep in heav-en-ly peace, _
w:Christ the Sav-ior is born, _
w:Je-sus Lord, at Thy birth, _
"G"(G2 D2) B,2 | "D7"D3 C A,2 | "G"G,6- | G,6 |]
w:Sleep _ in heav-en-ly peace. _
w:Christ _ the Sav-ior is born. _
w:Je- _ sus Lord, at Thy birth. _`,
    },
  ],
} satisfies Song;
