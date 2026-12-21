import type { Song } from "../types";

export default {
  slug: "awesome-god",
  labels: ["christmas"],
  title: "Awesome God",
  credit: "Rich Mullins · Michael W. Smith chart",
  key: "Em",
  capo: 0,
  meter: "4/4",
  bpm: 72,
  reference: {
    id: "nBnzAepXOE8",
    artist: "Rich Mullins",
    note: "Use capo 2 with these shapes for the full verses on this F♯ minor recording. The track runs near 74 BPM with extra chorus repeats. Play open at 72 BPM for the written arrangement.",
  },
  sections: [
    {
      name: "Verse 1", cue: "One bar per line",
      lines: [
        "When He [Em]rolls up His sleeves He ain’t just puttin’ on the ritz",
        "Our [Am]God is an [D]awesome [Em]God",
        "There is [Em]thunder in His footsteps and lightning in His fists",
        "Our [Am]God is an [D]awesome [Em]God",
        "The [C]Lord wasn’t joking when He kicked ’em out of [G]Eden",
        "It [D]wasn’t for no reason that He [G]shed [D]His [Em]blood",
        "His re[C]turn is very close and so you better be belie[G]vin’",
        "That our [Am]God is an [D]awesome [Em]God",
      ],
    },
    {
      name: "Chorus", cue: "Then verse 2",
      lines: [
        "Our [C]God is an [G]awesome God",
        "He [D]reigns from [Em]heaven above",
        "With [C]wisdom, [G]power and love",
        "Our [Am]God is an [D]awesome [Em]God",
      ],
    },
    {
      name: "Verse 2", cue: "Same response",
      lines: [
        "And when the [Em]sky was starless in the void of the night",
        "Our [Am]God is an [D]awesome [Em]God",
        "He spoke [Em]into the darkness and created the light",
        "Our [Am]God is an [D]awesome [Em]God",
        "[C]Judgement and wrath He poured out on [G]Sodom",
        "[D]Mercy and grace He [G]gave us [D]at the [Em]cross",
        "I [C]hope that we have not too quickly for[G]gotten",
        "That our [Am]God is an [D]awesome [Em]God!",
      ],
    },
    {
      name: "Final chorus", cue: "Hold the last Em",
      lines: [
        "Our [C]God is an [G]awesome God",
        "He [D]reigns from [Em]heaven above",
        "With [C]wisdom, [G]power and love",
        "Our [Am]God is an [D]awesome [Em]God",
      ],
    },
  ],
  rhythm: [
    {
      name: "Verse · call and response",
      bars: "Em Am,D,Em,Em Em Am,D,Em,Em",
      pattern: "D-DUD-DU",
      note: "Use this simple pulse for both verses. The tab shows a faster sixteenth-note option. Keep Am and D to one beat each.",
    },
    {
      name: "Verse · second half",
      bars: "C,G D,D,D,D,G,D,Em,Em C,G Am,D,Em,Em",
      pattern: "D-DUDUDU",
      note: "In the second bar, stay on D for two beats. Play G on 3, D on the next upbeat and Em on 4.",
    },
    {
      name: "Both choruses",
      bars: "C,G D,Em C,G Am,D,Em,Em",
      pattern: "D-D-D-DU",
      note: "Move on beat 3 for the first three bars. In the last bar, play Am and D one beat each, then land on Em.",
    },
  ],
  tab: [
    {
      name: "Call · sixteenth notes",
      note: "Rest the heel of your palm near the bridge. Brush down on each number and lift lightly for the last two upstrokes.",
      text: `    Em
    1 e & a 2 e & a 3 e & a 4 e & a
e |------0---0---0-------0---0---0-|
B |----0-0---0-0-0-----0-0---0-0-0-|
G |0---0-0---0-0-0-0---0-0---0-0-0-|
D |2---2-------2---2---2-------2---|
A |2---------------2---------------|
E |0---------------0---------------|`,
    },
    {
      name: "Response · three shapes",
      note: "Start each change with its bass note. Apply this figure in bars 2, 4 and 8 of either verse.",
      text: `    Am      D       Em
    1 e & a 2 e & a 3 e & a 4 e & a
e |------0-----2-2-------0---0---0-|
B |----1-1-----3-3-----0-0---0-0-0-|
G |----2-2-----2-2-----0-0---0-0-0-|
D |--------0-----------2-------2---|
A |0-------------------------------|
E |----------------0---------------|`,
    },
    {
      name: "Chorus · paired changes",
      note: "Strum the first bar, then the second, then the first again. End with the response above.",
      text: `    C       G        D       Em
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |----0-------3-3-|----2-------0-0-|
B |----1-------0-0-|----3-------0-0-|
G |----0-------0-0-|----2-------0-0-|
D |----2-------0---|0-----------2---|
A |3---------------|----------------|
E |--------3-------|--------0-------|`,
    },
  ],
  scoreNote: "The tenor part is in E minor. To join the recording, sing a whole step higher and use capo 2. Follow the recording for the last chorus repeats.",
  score: [
    {
      name: "Verse 1 · call and response",
      abc: `X:1
M:4/4
L:1/16
K:Em clef=treble-8
EE | "Em"EEEE E2DE FDEE G2E2 | "Am"E2EG "D"F2D2 "Em"E6 DG |
w: When He rolls up His sleeves He ain’t just put-tin’ on the ritz Our God is an awe-some God There is
"Em"GEDD EFDE FDE(F G)zE2 | "Am"E2EG "D"F2D2 "Em"E8 |
w: thun-der in His foot-steps and light-ning in His fists _ Our God is an awe-some God
"C"GGGG GGGG "G"GGGG AGE2 | "D"GFGG F2FF "G"G2 "D"F2 "Em"E2 E2 |
w: The Lord was-n’t jok-ing when He kicked ’em out of E-den It was-n’t for no rea-son that He shed His blood
"C"FGGG GGGE "G"GGGG FEEE | "Am"EEEE "D"G2 FD "Em"E6 |]
w: His re-turn is ver-y close and so you bet-ter be be-liev-in’ That our God is an awe-some God`,
    },
    {
      name: "Chorus · after each verse",
      abc: `X:2
M:4/4
L:1/16
K:Em clef=treble-8
D2 | "C"E6 EF "G"G2 D2 B2 A2 | "D"A6 F2 "Em"GG F E3 D2 |
w: Our God is an awe-some God He reigns from heav-en a-bove With
"C"E6 E(F "G"G2) D2 B2 A2 | "Am"A2 AA "D"G F3 "Em"E6 |]
w: wis-dom, pow-er and love Our God is an awe-some God`,
    },
    {
      name: "Verse 2 · return to the chorus",
      abc: `X:3
M:4/4
L:1/16
K:Em clef=treble-8
(3DEE | "Em"E2EF E2ED E2EE G2E2 | "Am"E2EG "D"F2D2 "Em"E6 F2 |
w: And when the sky was star-less in the void of the night Our God is an awe-some God He
"Em"G2DD E2DE DDEE FGE2 | "Am"E2EG "D"F2D2 "Em"E6 z2 |
w: spoke in-to the dark-ness and cre-at-ed the light Our God is an awe-some God
"C"GGGG G2G2 "G"GGG2 A2G2 | "D"F2FG A2F2 "G"G2 "D"F2 "Em"E2 D2 |
w: Judge-ment and wrath He poured out on Sod-om Mer-cy and grace He gave us at the cross
"C"GGGG G2GG "G"GGGE E2EE | "Am"E2EF "D"G2D2 "Em"E6 |]
w: I hope that we have not too quick-ly for-got-ten That our God is an awe-some God!`,
    },
  ],
} satisfies Song;
