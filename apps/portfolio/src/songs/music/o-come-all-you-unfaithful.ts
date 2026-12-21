import type { Song } from "../types";

export default {
  slug: "o-come-all-you-unfaithful",
  labels: ["christmas"],
  title: "O Come, All You Unfaithful",
  credit: "Lisa Clow & Bob Kauflin · Sovereign Grace Music",
  key: "D",
  capo: 0,
  meter: "6/8",
  bpm: 56,
  pulse: "♩.",
  reference: {
    id: "C-QHbpYjuIg",
    artist: "Sovereign Grace Music · Lisa Clow",
    note: "Play the four-bar intro twice with the recording and sing in D around 0:17. Add two instrumental bars after chorus 1. Use the longer vocal run on the first pass of the final chorus.",
  },
  sections: [
    { name: "Intro", cue: "4 bars", lines: ["[D] [D] [D] [D]"] },
    {
      name: "Verse 1",
      lines: [
        "O [D]come, all you unfaithful",
        "[Bm7]Come, weak and unstable",
        "[G2]Come, know you are [D/F#]not a[Em7]lone",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "O [D]come, barren and waiting [Bm7]ones",
        "Weary of praying, [G2]come",
        "See what your [D/F#]God has [Em7]done [Asus]",
      ],
    },
    {
      name: "Chorus",
      lines: [
        "Christ is [G2]born, Christ is [Bm7]born",
        "Christ is [Em7]born [Asus]for [D]you",
      ],
    },
    { name: "Interlude", cue: "After verse 2 only", lines: ["[D] [Dsus]"] },
    {
      name: "Verse 3",
      lines: [
        "O [D]come, bitter and broken",
        "[Bm7]Come with fears unspoken",
        "[G2]Come, taste of His [D/F#]perfect [Em7]love",
      ],
    },
    {
      name: "Verse 4",
      cue: "Then chorus",
      lines: [
        "O [D]come, guilty and hiding [Bm7]ones",
        "There is no need to [G2]run",
        "See what your [D/F#]God has [Em7]done [Asus]",
      ],
    },
    {
      name: "Bridge",
      lines: [
        "He’s the [G2]Lamb who was given",
        "[D/F#]Slain for our pardon",
        "His [Em7]promise is peace",
        "For [Asus]those who be[A]lieve",
        "He’s the [G2]Lamb who was given",
        "[D/F#]Slain for our pardon",
        "His [Em7]promise [D/F#]is [Gmaj7]peace [E7/G#]",
        "For [D/A]those who be[A]lieve",
      ],
    },
    {
      name: "Verse 5",
      lines: [
        "So [D]come, though you have nothing",
        "[Bm7]Come, He is the offering",
        "[G2]Come, see what your [D/F#]God has [Em]done [Asus]",
      ],
    },
    {
      name: "Final chorus",
      cue: "Twice",
      lines: [
        "Christ is [G2]born, Christ is [Bm7]born",
        "Christ is [Em7]born [Asus]for [D]you",
      ],
    },
    { name: "Outro", lines: ["[Dsus] [Bm7] [G/B] [Bm7] [D/A] [A]"] },
  ],
  rhythm: [
    { name: "Intro", bars: "D D D D", pattern: "B--P--", note: "Count 1 2 3, 4 5 6. Enter on the last eighth." },
    { name: "Verses 1 & 3", bars: "D D Bm7 Bm7 G2 D/F# Em7 Em7", pattern: "BPPBPP" },
    { name: "Verses 2, 4 & 5", bars: "D D Bm7 Bm7 G2 D/F# Em7 Asus", pattern: "D--D-U", note: "Use Em in place of Em7 for verse 5." },
    { name: "Chorus", bars: "G2 G2 Bm7 Bm7 Em7 Asus D D", pattern: "D-UD-U", note: "After verse 2 the recording adds D and Dsus. Sing once after verse 4 and twice after verse 5." },
    { name: "Bridge · first pass", bars: "G2 G2 D/F# D/F# Em7 Em7 Asus A", pattern: "D--D-U" },
    { name: "Bridge · second pass", bars: "G2 G2 D/F# D/F# Em7,D/F# Gmaj7,E7/G# D/A A", pattern: "D-UD-U", note: "Change the bass on counts 1 and 4 in the split bars." },
    { name: "Outro", bars: "Dsus Bm7 G/B,Bm7 D/A A", pattern: "B--P--", note: "Slow through D/A and hold A." },
  ],
  tab: [
    {
      name: "Intro · D pedal",
      note: "Count each group of three as a single pulse. Play the figure twice. Let the top note fall from G to F♯ in the second bar.",
      text: `  D            D
e|----2-------|----3-----2-|
B|--3-----3---|--3-----3---|
G|----------2-|------------|
D|0-----0-----|0-----0-----|
A|------------|------------|
E|------------|------------|`,
    },
    {
      name: "Verse · descending bass",
      note: "Move from G to F♯ to E with the thumb. Keep the open high E ringing through the Em7, then use the open fifth string under Asus.",
      text: `  G2           D/F#         Em7          Asus
e|----------3-|----------2-|----------0-|----------0-|
B|----3---3---|----3---3---|----3---3---|----3---3---|
G|--2---------|--2---------|--0---------|--2---------|
D|------------|------------|------------|------------|
A|------------|------------|------------|0-----0-----|
E|3-----3-----|2-----2-----|0-----0-----|------------|`,
    },
    {
      name: "Bridge · second ending",
      note: "Change the bass every three eighths for two bars. Keep the open A under D/A and A for the last two bars.",
      text: `  Em7   D/F#   Gmaj7 E7/G#  D/A          A
e|------------|----2-------|----2-------|----0-------|
B|----3-----3-|----------3-|--3-----3---|--2-----2---|
G|--0-----2---|--0-----4---|----------2-|----------2-|
D|------------|------------|------------|------------|
A|------------|------------|0-----0-----|0-----0-----|
E|0-----2-----|3-----4-----|------------|------------|`,
    },
  ],
  scoreNote: "Take two extra bars after the first chorus when playing along. The bridge and final vocal run follow the published lead sheet.",
  score: [
    {
      name: "Verses 1 & 3 · continue to the next verse",
      abc: `X:1
M:6/8
L:1/8
K:D
D | "D"D2 z A,DE | E3 F3 | "Bm7"D2 z A,DE | E3 F3 |
w: 1.~O come, all you un-faith-ful. Come, weak and un-sta-ble.
w: 3.~O come, bit-ter and bro-ken. Come with fears un-spo-ken.
"G2"B,2 z A,B,D | "D/F#"G3 F3 | "Em7"E6 | z3 z2 ||
w: Come, know you are not a-lone.
w: Come, taste of His per-fect love.`,
    },
    {
      name: "Verses 2, 4 & 5 · lead into chorus",
      abc: `X:2
M:6/8
L:1/8
K:D
D | "D"D2 z A,DE | E3 F3 | "Bm7"D2 z A,DE | E3 F3 |
w: 2.~O come, bar-ren and wait-ing ones, wea-ry of pray-ing,
w: 4.~O come, guilt-y and hid-ing ones, there is no need to
w: 5.~So come, though you have noth-ing. Come, He is the of-fering.
"G2"B,2 z A,B,D | "D/F#"G3 F3 | "Em7"E6 | "Asus"z3 ||
w: come, see what your God has done.
w: run, see what your God has done.
w: Come, see what your God has done.`,
    },
    {
      name: "Chorus · after verses 2 and 4",
      abc: `X:3
M:6/8
L:1/8
K:D
"Asus"D>A-A | "G2"A6 | z3 B2 E | "Bm7"F6 | z3 F2 E |
w: Christ is _ born, Christ is born, Christ is
"Em7"D4 z2 | "Asus"(F/E/-E2-E3) | "D"D6 | [1 "Dsus"z6 | "D"z6 | "Dsus"z3 z2 || [2 "Dsus"z3 "D"z |]
w: born for _ _ _ you.`,
    },
    {
      name: "Bridge · sing both endings",
      abc: `X:4
M:6/8
L:1/8
K:D
DA | "G2"A3-A GF | E2 D z3 | "D/F#"A3-A GF | E2 D z2 D |
w: He’s the Lamb _ who was giv-en, slain _ for our par-don. His
"Em7"F2 G-G F2 | E3 z2 D | "Asus"F2 G-G F2 | "A"E3 z DA |
w: prom-ise _ is peace for those who _ be-lieve. He’s the
"G2"A3-A GF | E2 D z3 | "D/F#"A3-A GF | E2 D z2 D |
w: Lamb _ who was giv-en, slain _ for our par-don. His
"Em7"F2 G-"D/F#"G F2 | "Gmaj7"E3 "E7/G#"z (DF) | "D/A"F2 G-G F2 | "A"E3-E2 |]
w: prom-ise _ is peace for _ those who _ be-lieve. _`,
    },
    {
      name: "Final chorus · both passes after verse 5",
      abc: `X:5
M:6/8
L:1/8
K:D
"Asus"D>A-A | "G2"A6 | z3 B2 E | "Bm7"F6 | z3 F2 E | "Em7"D4 z2 |
w: Christ is _ born, Christ is born, Christ is born
"Asus"(F E2-E DF) | "D"(F G/F/-F/G/ A G/F/E- | E D) z D>A-A |
w: for _ _ _ _ you _ _ _ _ _ _ _ _ _ _ Christ is _
"G2"A6 | z3 B2 E | "Bm7"F6 | z3 F2 E |
w: born, Christ is born, Christ is
"Em7"D4 z2 | "Asus"(F/E/-E2-E3) | "D"D6- | "Dsus"D3 z3 |]
w: born for _ _ _ you. _`,
    },
  ],
} satisfies Song;
