import type { Song } from "../types";

const lift = [
  "A [G7]thrill of hope, the [C]weary world rejoices,",
  "For [G7]yonder breaks a [C]new and glorious morn!",
];

export default {
  slug: "oh-holy-night",
  labels: ["christmas"],
  title: "Oh Holy Night",
  credit: "Adolphe Adam · John S. Dwight · HomeTown version",
  key: "E",
  capo: 4,
  meter: "6/8",
  bpm: 60,
  pulse: "♩.",
  reference: {
    id: "pUh7xDO-8bE",
    artist: "HomeTown",
    note: "Use C shapes with the capo at fret 4 to sound in E. Sing around 0:10. The small 8 under the treble clef means the voice sounds one octave lower. Follow the lead through the held notes.",
  },
  sections: [
    {
      name: "Verse 1",
      lines: [
        "[C]Oh holy night!",
        "The [F]stars are brightly [C]shining.",
        "It is the night of the [G7]dear Savior’s [C]birth!",
        "[C]Long lay the world in [F]sin and error [C]pining",
        "Till He ap[Em]pear’d and the [B7]soul felt its [Em]worth.",
        ...lift,
      ],
    },
    {
      name: "Chorus",
      cue: "Once after verse 1",
      lines: [
        "[Am]Fall on your [Em]knees,",
        "Oh [Dm]hear the angel [Am]voices.",
        "Oh [C]night [G7]– di[C]vine, [F]",
        "Oh [C]night [G7]when Christ was [C]born.",
      ],
    },
    {
      name: "Verse 2",
      cue: "Then chorus twice",
      lines: [
        "[C]Led by the light of [F]Faith serenely [C]beaming,",
        "With glowing hearts by His [G7]cradle we [C]stand.",
        "[C]So led by the light of a [F]star sweetly [C]gleaming,",
        "Here come the [Em]wise men from [B7]Orient [Em]land.",
        ...lift,
      ],
    },
    {
      name: "Ending",
      cue: "After the last chorus",
      lines: ["Oh [G7]night di[C]vine, [F]", "Oh [C]night [G7]di[C]vine."],
    },
  ],
  rhythm: [
    { name: "Verses · opening", bars: "C C F C C C G7 C C", pattern: "D-UD-U", note: "Use guitar shapes throughout. Count 1 2 3, 4 5 6 with a light upstroke on 3 and 6." },
    { name: "Verses · middle", bars: "C C F C C Em B7 Em Em", pattern: "D-UD-U", note: "Leave room for the singer’s pickup into “A thrill of hope”." },
    { name: "A thrill of hope", cueFreeName: "Pre-chorus", bars: "G7 G7 C C G7 G7 C C", pattern: "D-UD-U", note: "Gradually build toward the chorus." },
    { name: "Chorus", bars: "Am Am Em Em Dm Dm Am Am C G7 C F C G7 C C", pattern: "D--D--", note: "Use broad strokes. Play once after verse one and twice after verse two." },
    { name: "Ending", bars: "G7 G7 C C,F C G7 C C", pattern: "D--D--", note: "Slow down over the last four bars. Hold the final C." },
  ],
  tab: [
    {
      name: "Verse · opening arpeggio",
      note: "All frets count from the capo. Pluck six even eighth notes in each bar. Use the top four strings of F over its bass on the fourth string.",
      text: `   C            C            F            C
   1 2 3 4 5 6  1 2 3 4 5 6  1 2 3 4 5 6  1 2 3 4 5 6
e|-------0----|-------0----|-------1----|-------0----|
B|-----1---1--|-----1---1--|-----1---1--|-----1---1--|
G|---0-------0|---0-------0|---2-------2|---0-------0|
D|------------|------------|-3----------|------------|
A|-3----------|-3----------|------------|-3----------|
E|------------|------------|------------|------------|`,
    },
    {
      name: "Verse · minor turn",
      note: "Play under “appeared” or “wise men”. Use the middle finger on the A string for B7, then shift it back to the Em shape.",
      text: `   Em           B7           Em
   1 2 3 4 5 6  1 2 3 4 5 6  1 2 3 4 5 6
e|-------0----|-------2----|-------0----|
B|-----0---0--|-----0---0--|-----0---0--|
G|---0-------0|---2-------2|---0-------0|
D|------------|------------|------------|
A|------------|-2----------|------------|
E|-0----------|------------|-0----------|`,
    },
    {
      name: "Chorus · Fall on your knees",
      note: "Play each bar twice. Pinch the bass and treble together on beat one and lean into the second group of three.",
      text: `   Am           Em           Dm           Am
   1 2 3 4 5 6  1 2 3 4 5 6  1 2 3 4 5 6  1 2 3 4 5 6
e|-0-----0----|-0-----0----|-1-----1----|-0-----0----|
B|-----1---1--|-----0---0--|-----3---3--|-----1---1--|
G|---2-------2|---0-------0|---2-------2|---2-------2|
D|------------|------------|-0----------|------------|
A|-0----------|------------|------------|-0----------|
E|------------|-0----------|------------|------------|`,
    },
  ],
  scoreNote: "Sing an octave below the written notes. The later harmonies and ending are arranged for one voice using the traditional melody.",
  score: [
    {
      name: "Verses 1 and 2 · tenor in E, chord shapes at capo 4",
      abc: `X:1
M:6/8
L:1/8
K:E clef=treble-8
"C"G3 G2 G | B3-B2 B | "F"c2 c A2 c | "C"e4 B2 |
w:1.~Oh ho-ly night! _ The stars are bright-ly shin-ing.
w:2.~Led by the light _ of Faith se-rene-ly beam-ing,
z2 B G2 F | E3 (FG)A | "G7"B3 A2 F | "C"E6- | E3 z3 |
w:It is the night of _ the dear Sav-ior’s birth! _
w:With glow-ing hearts by _ His cra-dle we stand. _
"C"G3 GGG | B3 B2 B | "F"c2 c A2 c | "C"e4 B2 |
w:Long lay _ the world _ in sin and er-ror pin-ing
w:So led by the light of a star _ sweet-ly gleam-ing,
z2 B B2 G | "Em"d3 B2 c | "B7"d3 e2 d | "Em"G6- | G3 z2 B |
w:Till He ap-pear’d and the soul felt its worth. _ A
w:Here come the wise men from O-ri-ent land. _ A
"G7"B3 c3 | F3-F2 B | "C"cB e3 G | c3 B2 B |
w:thrill of hope, _ the wea-ry world re-joi-ces, For
"G7"B3 c3 | F3-F2 B | "C"c2 B e2 G | B3-B2 z |]
w:yon-der breaks _ a new and glo-rious morn! _`,
    },
    {
      name: "Chorus · once after verse 1, twice after verse 2",
      abc: `X:2
M:6/8
L:1/8
K:E clef=treble-8
"Am"e6- | e2 z d2 c | "Em"d6- | d4 z d |
w:Fall _ on your knees, _ Oh
"Dm"f6- | f2 c c2 c | "Am"e3 e3- | e4 z e |
w:hear _ the an-gel voi-ces. _ Oh
"C"(g6 | "G7"f3-f2) B | "C"e6- | "F"(e3 d2) c |
w:night _ _ di-vine, _ _ Oh
"C"B6- | "G7"B2 B c2 B | "C"B6- | B4 z2 |]
w:night _ when Christ was born. _`,
    },
    {
      name: "Ending · after the final chorus",
      abc: `X:3
M:6/8
L:1/8
K:E clef=treble-8
e | "G7"f6- | f4 z B | "C"g6- | (g3 "F"f2) e |
w:Oh night _ di-vine, _ _ Oh
"C"(e6 | "G7"d3 e2) f | "C"e6- | !fermata!e4 z |]
w:night _ _ di-vine. _`,
    },
  ],
} satisfies Song;
