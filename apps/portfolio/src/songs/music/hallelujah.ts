import type { Song } from "../types";

export default {
  slug: "hallelujah",
  title: "Hallelujah",
  credit: "Leonard Cohen · Jeff Buckley version",
  key: "D♭",
  capo: 1,
  meter: "12/8",
  bpm: 69,
  pulse: "♩.",
  reference: {
    id: "y8AWFf7EAc4",
    artist: "Jeff Buckley",
    note: "Live at Bearsville. Capo 1 sounds in D♭. The recording has a long guitar opening. Enter around 1:21 or use the short intro on the chart. The studio take uses open C shapes.",
  },
  sections: [
    {
      name: "Intro", cue: "Two beats per shape",
      lines: [
        "[C] [Am] [C] [Am]",
      ],
    },
    {
      name: "Verse 1", cue: "Count four pulses",
      lines: [
        "I [C]heard there was a [Am]secret chord",
        "That [C]David played and it [Am]pleased the Lord",
        "But [F]you don’t really care for [G]music, [C]do you? [G]",
        "Well it [C]goes like this the [F]fourth, the [G]fifth",
        "The [Am]minor fall and the [F]major lift",
        "The [G]baffled king com[E7]posing halle[Am]lujah",
      ],
    },
    {
      name: "Chorus", cue: "After verses 1–4",
      lines: [
        "Halle[F]lujah, halle[Am]lujah,",
        "halle[F]lujah, halle[C]lu-u-[G]u-u-[C]jah",
        "[Am] [C] [Am]",
      ],
    },
    {
      name: "Verse 2", cue: "Then chorus",
      lines: [
        "Well, your [C]faith was strong but you [Am]needed proof",
        "You [C]saw her bathing [Am]on the roof",
        "Her [F]beauty and the moonlight [G]over[C]threw you [G]",
        "She [C]tied you to her [F]kitchen [G]chair",
        "She [Am]broke your throne and she [F]cut your hair",
        "And [G]from your lips she [E7]drew the halle[Am]lujah",
      ],
    },
    {
      name: "Verse 3", cue: "Then chorus",
      lines: [
        "[C]Baby, I’ve been [Am]here before",
        "I’ve [C]seen this room and I’ve [Am]walked this floor, you know",
        "I [F]used to live alone be[G]fore I [C]knew you [G]",
        "I’ve [C]seen your flag on the [F]marble [G]arch",
        "And [Am]love is not a [F]victory march",
        "It’s a [G]cold and it’s a [E7]broken halle[Am]lujah",
      ],
    },
    {
      name: "Verse 4", cue: "Then chorus",
      lines: [
        "Well, there [C]was a time when you [Am]let me know",
        "What’s [C]really going [Am]on below",
        "But [F]now you never show that [G]to me [C]do you [G]",
        "But re[C]member when I [F]moved in [G]you",
        "And the [Am]holy dove was [F]moving too",
        "And [G]every breath we [E7]drew was halle[Am]lujah",
      ],
    },
    {
      name: "Verse 5", cue: "Straight to outro",
      lines: [
        "Well, [C]maybe there’s a [Am]God above",
        "But [C]all I’ve ever [Am]learned from love",
        "Was [F]how to shoot somebody [G]who out[C]drew you [G]",
        "And it’s [C]not a cry that you [F]hear at [G]night",
        "It’s [Am]not somebody who’s [F]seen the light",
        "It’s a [G]cold and it’s a [E7]broken halle[Am]lujah",
      ],
    },
    {
      name: "Outro", cue: "First two lines ×3, then extend",
      lines: [
        "Halle[F]lujah, halle[Am]lujah,",
        "halle[F]lujah, halle[C]lu-u-[G]u-u-jah",
        "Hal-le-[F]lu    [Am]—    [F]—    [Am]—",
        "[F]Hal-le-[G]lu-[C]jah",
      ],
    },
  ],
  rhythm: [
    {
      name: "Intro",
      bars: "C,Am C,Am",
      pattern: "BPPPPPBPPPPP",
      note: "Count four groups of three. Start each six-note figure on the bass.",
    },
    {
      name: "All five verses",
      bars: "C,Am C,Am F,G C,G C,C,F,G Am,F G,E7 Am",
      pattern: "D-DUDUD-DUDU",
      note: "Change on beat 3 of each paired bar. In bar 5, play F on beat 3 and G on beat 4.",
    },
    {
      name: "Chorus · after verses 1–4",
      bars: "F Am F C,G C,Am C,Am",
      pattern: "D--D-UD--D-U",
      note: "Use broad, even strokes for the first three bars. Return to the intro picking pattern for the final two.",
    },
    {
      name: "Outro · after verse 5",
      bars: "F Am F C,G F Am F C,G F Am F C,G F Am F Am F,G C",
      pattern: "D-UD-UD-UD-U",
      note: "Play the first four bars three times. On the third pass continue through the extra F and Am pairs. Slow into the last C.",
    },
  ],
  tab: [
    {
      name: "Intro · rolling bass",
      note: "Repeat this bar. Keep fingers 1 and 2 in place when moving between C and Am. Let the open first string sing.",
      text: `    C           Am
    1 + a 2 + a 3 + a 4 + a
e |------0-----------0-----|
B |----1---1-------1---1---|
G |--0-------0---2-------2-|
D |------------------------|
A |3-----------0-----------|
E |------------------------|`,
    },
    {
      name: "Verse · quick change",
      note: "In bar 5, play only three notes apiece on F and G. Take the next Am on the downbeat.",
      text: `    C           F     G
    1 + a 2 + a 3 + a 4 + a
e |------0-----------------|
B |----1---1-------1-----0-|
G |--0-------0---2-----0---|
D |------------3-----------|
A |3-----------------------|
E |------------------3-----|`,
    },
    {
      name: "Verse · turnaround",
      note: "For bars 7 and 8, let the open D on E7 lead to the fretted E on Am. Sustain the last Am before the refrain.",
      text: `    G           E7           Am
    1 + a 2 + a 3 + a 4 + a  1 + a 2 + a 3 + a 4 + a
e |------3-----------0-----|------0-----------0-----|
B |----0---0-------0---0---|----1---1-------1---1---|
G |--0-------0-------1-----|--2-------2---2-------2-|
D |--------------0-------0-|------------2-----------|
A |------------------------|0-----------------------|
E |3-----------0-----------|------------------------|`,
    },
  ],
  scoreNote: "Sing an octave below the written notes. Verses 2–5 share the opening melody. The live phrasing varies, and the outro is suggested.",
  score: [
    {
      name: "Verses 1–5 · sing one line of text per verse",
      abc: `X:1
M:12/8
L:1/8
K:Db clef=treble-8
A2 A | "Db"A2 A A AA "Bbm"B2 B B2 F | "Db"A2 A A AA "Bbm"B B B B2 A |
w: * 1.~I heard there was _ a se-cret chord That Da-vid played _ and it pleased the Lord _
w: 2.~Well, your faith was strong but you need-ed proof You saw her bath- _ ing on the roof _ _
w: * * 3.~Ba-by, I’ve _ been here be-fore I’ve seen this room and I’ve walked this floor, you know
w: 4.~Well, there was a time when you let me know What’s real-ly go- _ ing on be-low _ _
w: * 5.~Well, may-be there’s _ a God a-bove But all I’ve ev- _ er learned from love _ _
"Gb"B B B B B B "Ab"B2 A A2 A | "Db"A3 A3- "Ab"A3 A2 A |
w: But you don’t real-ly care for _ mu-sic, do you? _ Well it
w: Her beau-ty and the moon-light _ o-ver-threw you _ * She
w: I used to live a-lone be-fore _ I knew you _ * I’ve
w: But now you nev-er show that _ to me do you _ But re-
w: Was how to shoot some-bod-y _ who out-drew you _ And it’s
"Db"A2 A A AA "Gb"B2 B "Ab"c c A | "Bbm"d2 d d B B "Gb"d d d2 e e |
w: goes like this _ the fourth, the fifth _ The mi-nor fall and the ma-jor lift * The
w: tied you to _ her kitch-en chair _ She broke your throne and she cut your hair * And
w: seen your flag on the mar-ble arch _ And love is not a vic-to-ry march It’s a
w: mem-ber when _ I moved in you And the ho-ly dove _ was mov-ing too * And
w: not a cry that you hear at night _ It’s not some-bod-y who’s seen the light It’s a
"Ab"e2 e e2 d "F7"e2 e f2 e | "Bbm"d3 d6 |]
w: baf-fled king com-pos-ing hal-le-lu-jah
w: from your lips she drew the hal-le-lu-jah
w: cold and it’s a bro-ken hal-le-lu-jah
w: ev-ery breath we drew was hal-le-lu-jah
w: cold and it’s a bro-ken hal-le-lu-jah`,
    },
    {
      name: "Chorus · return to the next verse",
      abc: `X:2
M:12/8
L:1/8
K:Db clef=treble-8
F2 A | "Gb"B3 B6 B2 A | "Bbm"F3 F6 F2 A |
w: Hal-le-lu-jah, hal-le-lu-jah, hal-le-
"Gb"B3 B6 B2 A | "Db"F3 d3 "Ab"e3 (f2 e) |
w: lu-jah, hal-le-lu _ _ _ _
"Db"d6 "Bbm"z6 | "Db"z6 "Bbm"z3 |]
w: jah.`,
    },
    {
      name: "Suggested outro · three calls and a held ending",
      abc: `X:3
M:12/8
L:1/8
K:Db clef=treble-8
F2 A |: "^3 times""Gb"B3 B6 B2 A | "Bbm"F3 F6 F2 A |
w: Hal-le-lu-jah, hal-le-lu-jah, hal-le-
"Gb"B3 B6 B2 A | "Db"F4 G F "Ab"E3 F2 A :|
w: lu-jah, hal-le-lu _ _ _ hal-le-
"Gb"B6 B3 A3 | "Bbm"F9 F2 A | "Gb"B6 B3 A3 | "Bbm"F9 F2 A |
w: lu _ _ _ _ _ _ _ _ _ hal-le-
"Gb"B4 A2 "Ab"E6 | "Db"!fermata!D12 |]
w: lu _ _ jah.`,
    },
  ],
} satisfies Song;
