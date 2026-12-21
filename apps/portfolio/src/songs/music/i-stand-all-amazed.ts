import type { Song } from "../types";

export default {
  slug: "i-stand-all-amazed",
  labels: ["christmas"],
  title: "I Stand All Amazed",
  credit: "Charles H. Gabriel",
  key: "G",
  capo: 0,
  meter: "3/4",
  bpm: 76,
  reference: {
    id: "b7gxe01BkSA",
    artist: "LDS Hymns Channel",
    note: "Piano only, hymn 193. Enter on beat 3 around 0:20. The staff is in G. To match the piano in A♭, sing a semitone higher and play the G shapes with capo 1.",
  },
  sections: [
    {
      name: "Verse 1",
      cue: "Pickup on beat 3",
      lines: [
        "I [G]stand all a[G]mazed at the [G]love Jesus [D7]offers me",
        "Con[D7]fused at the [D7]grace that so",
        "[D7]Fully he [G]proffers me",
        "I [G]tremble to know that for me",
        "He was [D]crucified",
        "That [A7]for me a sinner, he suffered,",
        "He [D7]bled and died.",
      ],
    },
    {
      name: "Chorus",
      cue: "After every verse",
      lines: [
        "[G]Oh, it is [G]wonderful that he should",
        "[D7]Care for me, enough to [G]die for me!",
        "[G]Oh, it is [C]wonder[Am]ful,",
        "[G]Wonder[Am]ful [D7]to [G]me.",
      ],
    },
    {
      name: "Verse 2",
      cue: "Then chorus",
      lines: [
        "I [G]marvel that [G]He would de[G]scend",
        "From His [D7]throne divine",
        "To [D7]rescue a [D7]soul so re[D7]bellious",
        "And [G]proud as mine",
        "That [G]He should extend His great [D]love",
        "Unto such as I",
        "Suf[A7]ficient to own, to redeem,",
        "And to [D7]justify.",
      ],
    },
    {
      name: "Verse 3",
      cue: "Finish with chorus",
      lines: [
        "I [G]think of His [G]hands pierced and",
        "[G]Bleeding to [D7]pay the debt",
        "Such [D7]mercy, such [D7]love and de[D7]votion",
        "Can [G]I forget?",
        "No, [G]no, I will praise and adore",
        "At the [D]mercy seat",
        "Un[A7]til at the glorified throne,",
        "I kneel at [D7]His feet.",
      ],
    },
  ],
  rhythm: [
    { name: "Verses · first half", bars: "G G G D7 D7 D7 D7 G", pattern: "B-D-D-", note: "Start on the first full word after the pickup. Lead with the thumb, then brush twice." },
    { name: "Verses · second half", bars: "G G G D A7 A7 A7 D7", pattern: "B-DUD-", note: "Carry the last D7 into the chorus. Begin each new verse with a short pickup." },
    { name: "Chorus", bars: "G G D7 G G C,Am,Am G,Am,D7 G", pattern: "D-DUDU", note: "In bar 6, move to Am on beat 2. Change chords on every beat of bar 7. Hold the final G." },
  ],
  tab: [
    {
      name: "Verse · thumb and fingers",
      note: "Pick the low note with the thumb on 1. Pinch the top three strings together on 2 and 3. Keep the second pinch softer.",
      text: `  G            D7           D            A7
e|----3---3---|----2---2---|----2---2---|----0---0---|
B|----0---0---|----1---1---|----3---3---|----2---2---|
G|----0---0---|----2---2---|----2---2---|----0---0---|
D|------------|0-----------|0-----------|------------|
A|------------|------------|------------|0-----------|
E|3-----------|------------|------------|------------|`,
    },
    {
      name: "Chorus · last three bars",
      note: "Follow the moving bass. Pluck the two treble strings after each bass note, then let the last G ring under the held word.",
      text: `  C   Am       G   Am  D7   G
e|------------|----------2-|3-----------|
B|--1---1---1-|--0---1---1-|0-----------|
G|--0---2---2-|--0---2-----|0-----------|
D|--------2---|--------0---|0-----------|
A|3---0-------|----0-------|2-----------|
E|------------|3-----------|3-----------|`,
    },
  ],
  scoreNote: "Piano only. The hymn melody is written in G. Sing a semitone higher and use capo 1 to match the recording in A♭.",
  score: [
    {
      name: "Verses 1–3 · sing the chorus after each",
      abc: `X:1
M:3/4
L:1/8
K:G
D2 | "G"D2 G2 E2 | D2 B,2 C2 | D2 G2 E2 | "D7"F>E D3 D |
w: 1.~I stand all a-mazed at the love Je-sus of-fers me, Con-
w: 2.~I mar-vel that He would de-scend from His throne di-vine, To
w: 3.~I think of His hands pierced and bleed-ing to pay the debt. Such
"D7"D2 A2 G2 | F2 E2 C2 | F2 E2 F2 | "G"E>_E D3 D |
w: fused at the grace that so ful-ly he prof-fers me. I
w: res-cue a soul so re-bel-lious and proud as mine, That
w: mer-cy, such love and de-vo-tion can I for-get? No,
"G"D2 G2 E2 | D2 B,2 C2 | D2 G2 E2 | "D"F>G A3 A |
w: trem-ble to know that for me he was cru-ci-fied, That
w: He should ex-tend His great love un-to such as I, Suf-
w: no, I will praise and a-dore at the mer-cy seat, Un-
"A7"A2 ^c2 B2 | E2 F2 G2 | B2 A2 G2 | "D7"F>E D4 ||
w: for me, a sin-ner, he suf-fered, he bled and died.
w: fi-cient to own, to re-deem, and to jus-ti-fy.
w: til at the glo-ri-fied throne, I kneel at His feet.`,
    },
    {
      name: "Chorus · next verse on beat 3, hold the last time",
      abc: `X:2
M:3/4
L:1/8
K:G
"G"B2 B2 A2 | A>G GB AG | "D7"G>F FA GF | "G"E>D D4 |
w: Oh, it is won-der-ful that he should care for me, e-nough to die for me!
"G"d2 c2 B2 | "C"A>B "Am"c4 | "G"B>A "Am"G2 "D7"F2 | "G"G4 |]
w: Oh, it is won-der-ful, won-der-ful to me.`,
    },
  ],
} satisfies Song;
