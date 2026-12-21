import type { Song } from "../types";
import type { LineCue } from "../follow/types";

// Each half has four four-bar phrases. Return to T, not to the opening C.
const returnCues: LineCue[] = [
  [2, 0, 0, 0, 16, 20, 24],
  [2, 1, 32, 32, 40, 48],
  [2, 2, 64, 64, 80],
  [2, 3, 96, 96, 112],
];

export default {
  slug: "c-h-r-i-s-t-m-a-s",
  labels: ["christmas"],
  title: "C-H-R-I-S-T-M-A-S",
  credit: "Eddy Arnold · Jenny Lou Carson · Jim Reeves version",
  key: "G",
  capo: 0,
  meter: "4/4",
  bpm: 83,
  reference: {
    id: "1a_dgfK_CLE",
    artist: "Jim Reeves",
    note: "Listen for the four-bar introduction. The second pass starts at T. Let the singer lead the pause on the final line.",
  },
  sections: [
    { name: "Intro", cue: "Four bars", lines: ["[G] [G] [G] [G]"] },
    {
      name: "C · H · R · I · S",
      lines: [
        "[G]C is for the Christ Child, [C]born upon this day,",
        "[G]H for herald angels [D7]in the night.",
        "[G]R’s for our Redeemer, [C]I means Israel,",
        "[D7]S is for the star that shone [G]so bright.",
      ],
    },
    {
      name: "T · M · A · S", cue: "Play twice",
      lines: [
        "[D7]T is for three wise men…  [G]  [D]  [G]",
        "[A]M…   [A7]   [D7]",
        "[G]A…   [C]S…",
        "[D7]  [G]Day.",
      ],
    },
    { name: "Ending", cue: "Repeat the last line", lines: ["[D7] [D7] [N.C.] [C] [G]Day."] },
  ],
  rhythm: [
    { name: "Intro", bars: "G G G G", pattern: "B-D-B-D-", note: "Play the low G, brush the treble strings and repeat." },
    { name: "C through S", bars: "G G C C G G D7 D7 G G C C D7 D7 G G", pattern: "B-D-B-D-", note: "Give each letter a clear downbeat." },
    { name: "T through S · twice", bars: "D7 D7 G,D G A A7 D7 D7 G G C C D7 D7 G G", pattern: "B-D-B-D-", note: "Split G and D evenly. Return to T once, then take the ending." },
    { name: "Ending", bars: "D7 D7 N.C.,C", pattern: "D---D---", note: "Leave the first half of bar three to the singer. Bring C in on beat three." },
    { name: "Last chord", bars: "G", pattern: "D-------" },
  ],
  tab: [
    {
      name: "Intro · alternating bass",
      note: "Pick low G and the open D string with your thumb. Brush the top three strings on two and four.",
      text: `   G                G
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-----3-------3--|-----3-------3--|
B|-----0-------0--|-----0-------0--|
G|-----0-------0--|-----0-------0--|
D|---------0------|---------0------|
A|----------------|----------------|
E|-3--------------|-3--------------|`,
    },
    {
      name: "M · turn toward D7",
      note: "Release the fretting finger on the G string for A7. Keep the open A bass steady until the change to D7.",
      text: `   A                A7               D7
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-----0-------0--|-----0-------0--|-----2-------2--|
B|-----2-------2--|-----2-------2--|-----1-------1--|
G|-----2-------2--|-----0-------0--|-----2-------2--|
D|----------------|----------------|-0-------0------|
A|-0-------0------|-0-------0------|----------------|
E|----------------|----------------|----------------|`,
    },
  ],
  scoreNote: "A straight-time singing part in G. Follow the letter cues on the second staff. Play that staff twice before the short ending.",
  score: [
    {
      name: "C through S",
      abc: `X:1
M:4/4
L:1/8
K:G
"G"D4 D2 D2 | C2 C2 B,4 | "C"G4 G2 G2 | F2 E6 |
w:C is for the Christ Child, born up-on this day,
"G"G4 D2 D2 | D2 E2 D4 | "D7"D2 B,2 A,4- | A,6 z2 |
w:H for her-ald an-gels in the night. _
"G"D4 D2 D2 | C2 C2 B,4 | "C"G4 G2 G2 | F2 E6 |
w:R’s for our Re-deem-er, I means Is-ra-el,
"D7"F2 E2 D2 ^C2 | =C4 F,2 B,2 | "G"A,2 G,6- | G,6 z2 |]
w:S is for the star that shone so bright. _`,
    },
    {
      name: "T through S · twice",
      abc: `X:2
M:4/4
L:1/8
K:G
"D7"A,4 ^G,2 A,2 | B,2 C2 E4 | "G"D4 "D"D2 G,2 | "G"A,2 B,6 |
w:T is for three wise men…
"A"A,4 A,2 A,2 | "A7"A,2 G2 G4 | "D7"F2 E2 D4- | D6 z2 |
w:M…
"G"D4 D2 D2 | C2 C2 B,4 | "C"G4 G2 G2 | F2 E6 |
w:A… * * * * * S…
"D7"E2 F2 E2 D2 | ^C2 =C2 F,4 | "G"G,8- | G,6 z2 |]
w:* * * * * * * Day. _`,
    },
    {
      name: "Ending",
      abc: `X:3
M:4/4
L:1/8
K:G
"D7"E2 F2 E2 D2 | ^C4 =C4 | "N.C."F,4 "C"E,4 | "G"G,8 |]
w:* * * * * * * * Day.`,
    },
  ],
  plan: [
    { name: "Intro", rhythm: [0], cues: [[0, 0, 0, 0, 8, 16, 24]] },
    { name: "C through S", score: 0, rhythm: [1], cues: [
      [1, 0, 0, 0, 16], [1, 1, 32, 32, 48], [1, 2, 64, 64, 80], [1, 3, 96, 96, 112],
    ] },
    { name: "T through S", score: 1, rhythm: [2], cues: returnCues },
    { name: "T through S again", score: 1, rhythm: [2], cues: returnCues },
    { name: "Ending", score: 2, rhythm: [3, 4], cues: [[3, 0, 0, 0, 8, 16, 20, 24]] },
  ],
} satisfies Song;
