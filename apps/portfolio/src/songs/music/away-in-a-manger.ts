import type { Song } from "../types";

const firstLine = "[G]Away in a manger, no [C]crib for a [G]bed,";
const secondLine = "The [D]little Lord Jesus laid [G]down His sweet head.";
const lastLine = "The [D]little Lord [G]Jesus a[C]sleep on [D]the [G]hay.";

export default {
  slug: "away-in-a-manger",
  title: "Away in a Manger",
  credit: "James R. Murray · Cody Johnson version",
  key: "G",
  capo: 0,
  meter: "3/4",
  bpm: 100,
  reference: {
    id: "xyumF7WijPI",
    artist: "Cody Johnson",
    note: "From A Cody Johnson Christmas. Count in three. Listen for the fiddle and dobro after verse two, then sing the first verse again.",
  },
  sections: [
    { name: "Intro", lines: ["[D] [G] [A] [D] [G]"] },
    {
      name: "Verse 1",
      lines: [
        firstLine,
        secondLine,
        "The stars in the sky looked [C]down where He [G]lay,",
        lastLine + " [C]",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "The [G]cattle are lowing, the [C]baby a[G]wakes,",
        "But [D]little Lord Jesus no [G]crying He makes.",
        "I love Thee, Lord Jesus, look [C]down from the [G]sky,",
        "And [D]stay by my [G]cradle ’til [C]morning [D]is [G]nigh.",
      ],
    },
    { name: "Fiddle solo", lines: ["[G] [C] [G] [D] [G]"] },
    { name: "Dobro solo", lines: ["[G] [C] [G] [D] [G] [A] [D] [G]"] },
    {
      name: "Verse 3",
      lines: [
        firstLine,
        secondLine,
        "[D]The [G]stars in the sky looked [C]down where He [G]lay,",
        lastLine,
        "The [D]little Lord [G]Jesus a[A7]sleep on [D]the [G]hay.",
      ],
    },
  ],
  rhythm: [
    { name: "Intro", bars: "D D G G A A D G", pattern: "D-D-D-", note: "Count three downstrokes and stress the first one. Sing “A-” on beat three of the last bar." },
    { name: "Verses 1–3", bars: "G G C G D D G G G G C G D G C,C,D G", pattern: "D-D-D-", note: "After verse one, play a C turnaround. In verse three, play D on beat three of bar eight." },
    { name: "Fiddle solo", bars: "G G C G D D G G", pattern: "B-D-D-", note: "After verse two, pick the bass on one and brush the upper strings twice." },
    { name: "Dobro solo", bars: "G G C G D G A,A,D G", pattern: "B-D-D-", note: "Go straight into verse three." },
    { name: "Last line again", bars: "D G A7,A7,D G", pattern: "D-D-D-", note: "Repeat the last line with A7 in place of C. Let the final G ring." },
  ],
  tab: [
    {
      name: "Intro · D to G",
      note: "Play a bass note on beat one followed by two gentle pinches. Alternate D and A under the D chord.",
      text: `   D            D            G
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|-----2---2--|-----2---2--|-----3---3--|
B|-----3---3--|-----3---3--|-----0---0--|
G|-----2---2--|-----2---2--|-----0---0--|
D|-0----------|------------|------------|
A|------------|-0----------|------------|
E|------------|------------|-3----------|`,
    },
    {
      name: "Verses · G to C",
      note: "Use this softer picking figure under the voice. The high notes fall on beat two. Change the bass to the A string for C.",
      text: `   G            G            C
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|-----3------|-----3------|-----0------|
B|---0---0---0|---0---0---0|---1---1---1|
G|---------0--|---------0--|---------0--|
D|------------|-0----------|------------|
A|------------|------------|-3----------|
E|-3----------|------------|------------|`,
    },
    {
      name: "Dobro exit and final tag",
      note: "These are the final two bars. For the dobro exit, play fret 2 on the G string under A. For the vocal tag, leave that string open for A7.",
      text: `   A7      D    G
   1 & 2 & 3 &  1 & 2 & 3 &
e|-----0---2--|-3----------|
B|---2-----3--|-0----------|
G|-------0-2--|-0----------|
D|---------0--|------------|
A|-0----------|------------|
E|------------|-3----------|`,
    },
  ],
  score: [
    {
      name: "Verses 1 and 2",
      abc: `X:1
M:3/4
L:1/8
K:G
"G"d2 | d3 c B2 | B3 A G2 | "C"G2 F2 E2 | "G"D4 D2 |
w:1.~A-way in a man-ger, no crib for a bed, The
w:2.~The cat-tle are low-ing, the ba-by a-wakes, But
"D"D3 E D2 | D2 A2 F2 | "G"E2 D2 G2 | B4 d2 |
w:lit-tle Lord Je-sus laid down His sweet head. The
w:lit-tle Lord Je-sus no cry-ing He makes. I
"G"d3 c B2 | B3 A G2 | "C"G2 F2 E2 | "G"D4 D2 |
w:stars in the sky _ looked down where He lay, The
w:love Thee, Lord Je-sus, look down from the sky, And
"D"c3 B A2 | "G"B2 A2 G2 | "C"A2 E2 "D"F2 | "G"G4 |]
w:lit-tle Lord Je-sus a-sleep on the hay.
w:stay by my cra-dle ’til morn-ing is nigh.`,
    },
    {
      name: "Verse 3 · after both solos",
      abc: `X:2
M:3/4
L:1/8
K:G
"G"d2 | d3 c B2 | B3 A G2 | "C"G2 F2 E2 | "G"D4 D2 |
w:A-way in a man-ger, no crib for a bed, The
"D"D3 E D2 | D2 A2 F2 | "G"E2 D2 G2 | B4 "D"d2 |
w:lit-tle Lord Je-sus laid down His sweet head. The
"G"d3 c B2 | B3 A G2 | "C"G2 F2 E2 | "G"D4 D2 |
w:stars in the sky _ looked down where He lay, The
"D"c3 B A2 | "G"B2 A2 G2 | "C"A2 E2 "D"F2 | "G"G4 D2 |
w:lit-tle Lord Je-sus a-sleep on the hay. The
"D"c3 B A2 | "G"B2 A2 G2 | "A7"A2 E2 "D"F2 | "G"!fermata!G4 |]
w:lit-tle Lord Je-sus a-sleep on the hay.`,
    },
  ],
} satisfies Song;
