import type { Song } from "../types";

// The verse picks up on beat three. Each of its eight changes lasts two bars.
const waltz = "C C F F G G C C C C F F G G C C";

export default {
  slug: "silver-bells",
  labels: ["christmas"],
  title: "Silver Bells",
  credit: "Jay Livingston & Ray Evans · Children’s voices",
  key: "C",
  capo: 0,
  meter: "3/4",
  bpm: 98,
  reference: {
    id: "V3Omhgwnl1A",
    artist: "Neil Archer",
    note: "Piano in C. Listen for the three-beat sway. Our version gives the singers two bars to come in and leaves room for bells between verses.",
  },
  sections: [
    { name: "Intro", cue: "One bar each", lines: ["[G] [C]"] },
    {
      name: "Verse 1",
      cue: "Two bars per chord",
      lines: ["City [C]sidewalks…           [F]", "[G] [C]", "[C] [F]", "[G] [C]"],
    },
    {
      name: "Chorus",
      cue: "Two bars per chord",
      lines: ["[C]Silver bells…               [F]", "[G] [C]", "[C]Ring-a-ling…              [F]", "[G] [C]"],
    },
    { name: "Bell answer", cue: "One bar each", lines: ["[F] [G]"] },
    {
      name: "Verse 2",
      cue: "Two bars per chord",
      lines: ["Strings of [C]streetlights…      [F]", "[G] [C]", "[C] [F]", "[G] [C]"],
    },
    {
      name: "Final chorus",
      cue: "Two bars per chord",
      lines: ["[C]Silver bells…               [F]", "[G] [C]", "[C]Ring-a-ling…              [F]", "[G] [C]"],
    },
    { name: "Outro", cue: "One bar each · let C ring", lines: ["[F] [C]"] },
  ],
  rhythm: [
    { name: "Intro", bars: "G C", pattern: "B-P-P-", note: "Count two bars aloud. The singers enter on the last beat." },
    { name: "Both verses", bars: waltz, pattern: "B-D-D-", note: "Thumb the root on one and brush the higher strings on two and three." },
    { name: "Both choruses", bars: waltz, pattern: "D-DUD-", note: "Let the voices lead. The bells can answer each held note." },
    { name: "Bell answer", bars: "F G", pattern: "B-D-D-", note: "Ring F–C–F then G–G. The bells rest on beat three of G for the verse pickup." },
    { name: "After the final chorus", bars: "F C", pattern: "D-----", note: "Give each chord three beats. Cut off together after the last C." },
  ],
  tab: [
    {
      name: "Verse · two bars of C",
      note: "Alternate C and low G with the thumb. Keep the C shape down while you pinch the top strings.",
      text: `   C            C
   1 & 2 & 3 &  1 & 2 & 3 &
e|-----0---0--|-----0---0--|
B|-----1---1--|-----1---1--|
G|-----0---0--|-----0---0--|
D|------------|------------|
A|-3----------|------------|
E|------------|-3----------|`,
    },
    {
      name: "Bell answer · F to G",
      note: "After the first chorus, the bells play F–C–F, then G–G. Double the bells on the two highest strings over the bass notes, leaving beat three of G clear for the next vocal pickup.",
      text: `   F            G
   1 & 2 & 3 &  1 & 2 & 3 &
e|-1-------1--|-3---3------|
B|-----1------|------------|
G|------------|------------|
D|-3----------|------------|
A|------------|------------|
E|------------|-3----------|`,
    },
    {
      name: "Children’s bells · chorus echo",
      note: "Use C, E, F and G bells. Count a silent bar, then ring E–G–E on beats one, two and three. Rest for one bar, then ring F–C–F. Leave three bars clear for the singers and finish with E–C on beats one and two. Play twice per chorus.",
      text: `   C            C            F            F
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|------------|-0---3---0--|------------|-1-------1--|
B|------------|------------|------------|-----1------|
G|------------|------------|------------|------------|
D|------------|------------|------------|------------|
A|------------|------------|------------|------------|
E|------------|------------|------------|------------|

   G            G            C            C
   1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &  1 & 2 & 3 &
e|------------|------------|------------|-0----------|
B|------------|------------|------------|-----1------|
G|------------|------------|------------|------------|
D|------------|------------|------------|------------|
A|------------|------------|------------|------------|
E|------------|------------|------------|------------|`,
    },
  ],
  scoreNote: "Singing guide in C with entry words. Take the two pickup notes on beat three. Sing the verse and chorus twice, with a two-bar bell answer between passes. Tabs includes an optional four-bell echo for the chorus.",
  score: [
    {
      name: "Verses 1 and 2",
      abc: `X:1
M:3/4
L:1/8
K:C
cA | "C"G2 E2 cA | G2 E2 ed | "F"c2 A2 A2 | A4 dc |
w:1.~Cit-y side-walks…
w:2.~Strings of street-lights…
"G"B2 G2 ^F2 | F2 G3 F | "C"F2 E4- | E2 z2 cA |
"C"G2 E2 cA | G2 E2 ed | "F"c2 A2 A2 | A4 dc |
"G"B2 G2 ^F2 | F2 G2 d2 | "C"c6- | c4 z2 ||`,
    },
    {
      name: "Chorus · both times",
      abc: `X:2
M:3/4
L:1/8
K:C
"C"E F G4- | G6 | "F"A B c4- | c6 |
w:Sil-ver bells…
"G"B2 B2 c2 | d4 cB | "C"c2 G4- | G4 z2 |
"C"E F G4- | G6 | "F"A B c4- | c6 |
w:Ring-a-ling…
"G"B2 B2 c2 | d2 c2 B2 | "C"c6- | c6 |]`,
    },
  ],
  plan: [
    { name: "Intro", rhythm: [0], cues: [[0, 0, 0, 0, 6]] },
    { name: "Verse 1", score: 0, rhythm: [1], cues: [
      [1, 0, 0, 2, 14], [1, 1, 24, 26, 38], [1, 2, 48, 50, 62], [1, 3, 72, 74, 86],
    ] },
    { name: "Chorus", score: 1, rhythm: [2], cues: [
      [2, 0, 0, 0, 12], [2, 1, 24, 24, 36], [2, 2, 48, 48, 60], [2, 3, 72, 72, 84],
    ] },
    { name: "Bell answer", rhythm: [3], cues: [[3, 0, 0, 0, 6]] },
    { name: "Verse 2", score: 0, rhythm: [1], cues: [
      [4, 0, 0, 2, 14], [4, 1, 24, 26, 38], [4, 2, 48, 50, 62], [4, 3, 72, 74, 86],
    ] },
    { name: "Final chorus", score: 1, rhythm: [2], cues: [
      [5, 0, 0, 0, 12], [5, 1, 24, 24, 36], [5, 2, 48, 48, 60], [5, 3, 72, 72, 84],
    ] },
    { name: "Outro", rhythm: [4], cues: [[6, 0, 0, 0, 6]] },
  ],
} satisfies Song;
