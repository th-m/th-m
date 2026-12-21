import type { Song } from "../types";

// Each entry begins on beat three of the previous measure. The last
// refrain repeats without singing a seventh verse.
const refrain: NonNullable<Song["plan"]>[number] = {
  name: "Final refrain", score: 1, rhythm: [1],
  cues: [
    [1, 0, 0, 2, 8, 14, 20],
    [1, 1, 26, 26, 32, 38, 42, 44],
  ],
};
const plan = [0, 2, 3, 4, 5, 6].flatMap((section, i): NonNullable<Song["plan"]> => [
  {
    name: `Verse ${i + 1}`, score: 0, rhythm: [0, 0],
    cues: [
      [section, 0, 0, 2, 8, 14, 20],
      [section, 1, 24, 26, 32, 38, 42, 44],
      [section, 2, 48, 50, 56, 62, 68],
      [section, 3, 72, 74, 80, 86, 90, 92],
    ],
  },
  { ...refrain, name: `Refrain ${i + 1}` },
]);

export default {
  slug: "the-first-noel",
  labels: ["christmas"],
  title: "The First Noel",
  credit: "Traditional English carol",
  key: "G",
  capo: 0,
  meter: "3/4",
  bpm: 88,
  reference: {
    id: "9ZMzERztyLE",
    start: 399,
    artist: "Simplified Piano",
    note: "The play-along in G starts at 6:39. Use Melody for all six verses and the repeated final refrain.",
  },
  sections: [
    {
      name: "Verse 1",
      cue: "Enter on beat three",
      lines: [
        "The [G]first No[D]el the [C]angels did [G]say",
        "Was to [C]certain poor [G/B]shepherds in [C]fields as [D]they [G]lay.",
        "In [G]fields where [D]they lay [C]keeping their [G]sheep,",
        "On a [C]cold winter’s [G/B]night that [C]was [D]so [G]deep.",
      ],
    },
    {
      name: "Refrain",
      cue: "After each verse",
      lines: [
        "No[G]el, No[D]el, No[C]el, No[G]el,",
        "[C]Born is the [G/B]King of [C]Is[D]ra[G]el!",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "They [G]looked [D]up and [C]saw a [G]star,",
        "Shining [C]in the east [G/B]beyond [C]them[D]— [G]far.",
        "And [G]to the [D]earth it [C]gave great [G]light,",
        "And [C]so it con[G/B]tinued [C]both day [D]and [G]night.",
      ],
    },
    {
      name: "Verse 3",
      lines: [
        "And [G]by the [D]light of [C]that same [G]star,",
        "Three [C]wise men [G/B]came from [C]coun[D]try [G]far.",
        "To [G]seek for a [D]King [C]was their in[G]tent,",
        "And to [C]follow the [G/B]star wher[C]ever [D]it [G]went.",
      ],
    },
    {
      name: "Verse 4",
      lines: [
        "This [G]star drew [D]nigh to [C]the north[G]west,",
        "O’er [C]Bethlehem [G/B]it [C]took [D]its [G]rest,",
        "And [G]there it [D]did both [C]stop and [G]stay",
        "Right [C]over the [G/B]place where [C]Je[D]sus [G]lay.",
      ],
    },
    {
      name: "Verse 5",
      lines: [
        "Then [G]entered [D]in those [C]wise men [G]three,",
        "Full [C]reverent[G/B]ly up[C]on [D]their [G]knee,",
        "And [G]offered [D]there in [C]His pres[G]ence",
        "Their [C]gold and [G/B]myrrh and [C]frank[D]in[G]cense.",
      ],
    },
    {
      name: "Verse 6",
      cue: "Sing refrain twice",
      lines: [
        "Then [G]let us [D]all with [C]one ac[G]cord",
        "Sing [C]praises to [G/B]our [C]heaven[D]ly [G]Lord,",
        "That [G]hath made [D]heav’n and [C]earth of [G]naught,",
        "And [C]with His [G/B]blood man[C]kind [D]hath [G]bought.",
      ],
    },
  ],
  rhythm: [
    {
      name: "Verse · play twice",
      bars: "G D C G C G/B C,C,D G",
      pattern: "B-D-D-",
      note: "Start the voice on beat three, then bring in the guitar on beat one. In bar seven hold C for two beats and change to D for the third.",
    },
    {
      name: "Refrain · once per verse",
      bars: "G D C G C G/B C,C,D G",
      pattern: "D-DUDU",
      note: "Use light upstrokes between the longer sung notes. Repeat this row after the sixth verse and let the last G ring.",
    },
  ],
  tab: [
    {
      name: "Verse · opening",
      note: "Sound the low G with your thumb. Pinch the upper three strings together on beats two and three, changing bass strings for D.",
      text: `   G            D
   1 & 2 & 3 &  1 & 2 & 3 &
e|-----3---3--|-----2---2--|
B|-----0---0--|-----3---3--|
G|-----0---0--|-----2---2--|
D|------------|-0----------|
A|------------|------------|
E|-3----------|------------|`,
    },
    {
      name: "Bass descent",
      note: "Move one fret down the A string from C to B. Keep that bass note ringing while you pick the open strings of G/B.",
      text: `   C            G/B
   1 & 2 & 3 &  1 & 2 & 3 &
e|-------0----|-------3----|
B|-----1---1--|-----0---0--|
G|---0-------0|---0-------0|
D|------------|------------|
A|-3----------|-2----------|
E|------------|------------|`,
    },
    {
      name: "Last two bars",
      note: "Pinch D on beat three and let the whole group land together on G. Use this ending for both the verse and the refrain.",
      text: `   C       D    G
   1 & 2 & 3 &  1 & 2 & 3 &
e|-----0---2--|-3----------|
B|-----1---3--|-0----------|
G|-----0---2--|-0----------|
D|---------0--|------------|
A|-3----------|------------|
E|------------|-3----------|`,
    },
  ],
  scoreNote: "The two pickup notes share beat three. Return to the refrain after each verse and sing it twice at the end.",
  score: [
    {
      name: "Verses 1–6",
      abc: `X:1
M:3/4
L:1/8
K:G
BA | "G"G3 A Bc | "D"d4 ef | "C"g2 f2 e2 | "G"d4
w:1.~The * first * No-*el the * an-gels did say
w:2.~They * look- * ed * up and * saw * a star,
w:3.~And * by * the * light of * that * same star,
w:4.~This * star * drew * nigh to * the * north-west,
w:5.~Then * en-*tered * in those * wise * men three,
w:6.~Then * let * us * all with * one * ac-cord
ef | "C"g2 f2 e2 | "G/B"d2 e2 f2 | "C"g2 d2 "D"c2 | "G"B4
w:Was to cer-tain poor shep-herds in fields as they lay.
w:Shin-ing in the east be-yond * them * * far.
w:Three * wise * men came * from coun-*try far.
w:O’er * Beth-le-hem it * * took * its rest,
w:Full * rev-er-ent-ly * up-on * their knee,
w:Sing * prais-es to our * * heav-en-ly Lord,
BA | "G"G3 A Bc | "D"d4 ef | "C"g2 f2 e2 | "G"d4
w:In * fields * where * they lay * keep-ing their sheep,
w:And * to * the * earth it * gave * great light,
w:To * seek * for a King * * was their in-tent,
w:And * there * it * did both * stop * and stay
w:And * of-*fered * there in * His * pres-ence
w:That * hath * made * heav’n and * earth * of naught,
ef | "C"g2 f2 e2 | "G/B"d2 e2 f2 | "C"g2 d2 "D"c2 | "G"B4 |]
w:On a cold win-ter’s night * that was * so deep.
w:And * so it con-tin-*ued both day and night.
w:And to fol-low the star * wher-ev-er it went.
w:Right * o-ver the place * where Je-*sus lay.
w:Their * gold * and myrrh * and frank-*in-cense.
w:And * with * His blood * man-kind * hath bought.`,
    },
    {
      name: "Refrain",
      abc: `X:2
M:3/4
L:1/8
K:G
BA | "G"G3 A Bc | "D"d4 gf | "C"e4 e2 | "G"d6 |
w:No-*el, * No-*el, No-*el, No-el,
"C"g2 f2 e2 | "G/B"d2 e2 f2 | "C"g2 d2 "D"c2 | "G"B4 |]
w:Born is the King * of Is-*ra-el!`,
    },
  ],
  plan: [...plan, refrain],
} satisfies Song;
