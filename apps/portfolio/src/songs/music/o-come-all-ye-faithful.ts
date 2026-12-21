import type { Song } from "../types";

export default {
  slug: "o-come-all-ye-faithful",
  labels: ["christmas"],
  title: "O Come, All Ye Faithful",
  credit: "John Francis Wade · Frederick Oakeley",
  key: "G",
  capo: 0,
  meter: "4/4",
  bpm: 80,
  reference: {
    id: "sRiXoJ9ZabY",
    artist: "Sophie’s Accompaniments",
    note: "Instrumental piano in G, about 95 BPM. Sing the first pickup around 0:18. Try 0.85× for the chart tempo. The recording covers three verses. Repeat the last pass for verse four.",
  },
  sections: [
    {
      name: "Intro",
      lines: ["[C] [Am] [D/C] [G] [D/G]"],
    },
    {
      name: "Verse 1",
      lines: [
        "O [G]come, all ye [D]faithful,",
        "[G]Joyful and tri[D]umphant,",
        "O [Em]come ye, O [D]come ye to [A]Bethle[D]hem.",
        "[G]Come and be[C]hold [G]Him,",
        "[Em]Born the [C]King of [D]angels.",
      ],
    },
    {
      name: "Refrain",
      cue: "After every verse",
      lines: [
        "O [G]come, let us adore Him,",
        "O [G]come, let us a[Em]dore [D]Him,",
        "O [C]come, let [Am]us a[D]dore [C]Him,",
        "[G]Christ [D]– the [G]Lord.",
      ],
    },
    {
      name: "Verse 2",
      cue: "Then refrain",
      lines: [
        "[G]God of God, [D]Light of [G]Light e[D]ternal,",
        "Lo! [Em]he ab[D]hors not the [A]Virgin’s [D]womb,",
        "[G]Son of the [C]Fa[G]ther,",
        "Be[Em]gotten, [C]not cre[D]ated.",
      ],
    },
    {
      name: "Verse 3",
      cue: "Then refrain",
      lines: [
        "O [G]sing, choirs of [D]angels,",
        "[G]Sing in exul[D]tation,",
        "[Em]Sing all ye [D]citizens of [A]Heaven a[D]bove,",
        "[G]Glory to [C]God, [G]all [Em]glory [C]in the [D]Highest.",
      ],
    },
    {
      name: "Verse 4",
      cue: "Finish with refrain",
      lines: [
        "[G]Yea, Lord, we [D]greet Thee,",
        "[G]Born this happy [D]morning,",
        "[Em]Jesus, to [D]Thee be all [A]glory [D]giv’n,",
        "[G]Word of the [C]Fa[G]ther,",
        "[Em]Now in [C]flesh ap[D]pearing.",
      ],
    },
  ],
  rhythm: [
    { name: "Intro", bars: "C Am D/C G,D/G", pattern: "D-D-D-D-", note: "Keep the bass on G for the final two beats. The vocal pickup is on beat four." },
    { name: "Verses 1–4", bars: "G D G G,D Em D A D G C,G Em,C D", pattern: "D-D-D-D-", note: "Follow each verse with the refrain. In verse 2, move to D on “Light”." },
    { name: "Refrain", bars: "G G G Em,D C,Am D,C G,D G", pattern: "D-D-D-D-", note: "Change to D on beat three of bar four. Hold the final G." },
  ],
  tab: [
    {
      name: "Intro · C and Am",
      note: "Let the top three strings ring. Keep the first finger on the B string when changing from C to Am.",
      text: `   C                Am
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-------0--------|-------0--------|
B|-----1---1-----1|-----1---1-----1|
G|---0-------0----|---2-------2----|
D|-------------2--|-------------2--|
A|-3--------------|-0--------------|
E|----------------|----------------|`,
    },
    {
      name: "Intro · D/C to G and D/G",
      note: "Play C on the A string under the D shape. For D/G, keep the low G under the last two beats.",
      text: `   D/C              G       D/G
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-------2--------|-------3-------2|
B|-----3---3-----3|-----0-------3--|
G|---2-------2----|---0-------2----|
D|-------------0--|----------------|
A|-3--------------|----------------|
E|----------------|-3-------3------|`,
    },
    {
      name: "Refrain · last three bars",
      note: "Pinch each new bass note with the treble. Let the last G ring through beat four.",
      text: `   D       C        G       D        G
   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|-2-------0------|-3-------2------|-3--------------|
B|-----3-------1--|-----0-------3--|-0--------------|
G|---2---2---0---0|---0---0---2---2|-0--------------|
D|-0--------------|---------0------|----------------|
A|---------3------|----------------|----------------|
E|----------------|-3--------------|-3--------------|`,
    },
  ],
  scoreNote: "Piano only. Sing the traditional melody in G. The recording covers three verses. Repeat the tune for verse 4.",
  score: [
    {
      name: "Verses 1–4 · traditional melody over piano",
      abc: `X:1
M:4/4
L:1/4
K:G
G | "G"G2 D G | "D"A2 D2 | "G"B A B c | B2 "D"A G |
w:1.~O come, all ye faith-ful, joy-ful and tri-um-phant, O
w:* 2.~God _ of God, _ Light of Light e-ter-nal, *
w:3.~O sing, choirs of an-gels, sing in ex-ul-ta-tion, *
w:* 4.~Yea, Lord, we greet Thee, born this hap-py morn-ing, *
"Em"G2 F E | "D"F G A B | "A"F2 E>D | "D"D4 |
w:come ye, O come _ ye to Beth- _ le-hem.
w:Lo! he ab-hors _ not the Vir- _ gin’s womb,
w:Sing all ye cit-i-zens of Heav-en a-bove,
w:Je-sus, to Thee _ be all glo- _ ry giv’n.
"G"d2 c B | "C"c2 "G"B>B | "Em"A B "C"G A | "D"(F>E) D |]
w:Come and be-hold Him, _ born the King of an- _ gels.
w:Son of the Fa-ther, be-got-ten, not cre-at- _ ed.
w:Glo-ry to God, all _ glo-ry in the High- _ est.
w:Word of the Fa-ther, _ now in flesh ap-pear- _ ing.`,
    },
    {
      name: "Refrain · after each verse",
      abc: `X:2
M:4/4
L:1/4
K:G
G | "G"G F G A | G2 D B | "G"B A B c | "Em"B2 "D"A B |
w:O come, let us a-dore Him, O come, let us a-dore Him, O
"C"c B "Am"A G | "D"F2 "C"(G c) | "G"(B2 "D"A)>G | "G"G3 |]
w:come, let us a-dore Him, _ Christ _ the Lord.`,
    },
  ],
} satisfies Song;
