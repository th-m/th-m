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
    note: "Live at Bearsville. Use capo 1 for the video. For the studio take, play the same shapes without a capo. Allow the pace to stretch at the ends of phrases.",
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
        "[F] [Am] [F] [Am]",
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
  score: [
    {
      name: "Verses 1–5 · concert pitch",
      abc: `X:1
M:12/8
L:1/8
K:Db
A A A | "Db"A2 A A2 A "Bbm"B2 B B3 | "Db"F A A A A A "Bbm"B B B B2 A |
w: * * 1.~I heard there was a se-cret chord That Da-vid played and it pleased the Lord _ _
w: 2.~Well, your faith was strong but you need-ed proof You saw her bath-ing on the roof _ _ _
w: * * * 3.~Ba-by, I’ve been here be-fore I’ve seen this room and I’ve walked this floor, you know
w: 4.~Well, there was a time when you let me know What’s real-ly go-ing on be-low _ _ _
w: * * 5.~Well, may-be there’s a God a-bove But all I’ve ev-er learned from love _ _ _
"Gb"B2 B B2 B "Ab"B2 A A2 G | "Db"A3 A3 "Ab"A4 z2 |
w: But you don’t real-ly care for mu-sic, do you?
w: Her beau-ty and the moon-light o-ver-threw you
w: I used to live a-lone be-fore I knew you
w: But now you nev-er show that to me do you
w: Was how to shoot some-bod-y who out-drew you
"Db"A A AA A A "Gb"B2 B "Ab"c2 A | "Bbm"d2 d d2 B "Gb"d2 d e d d |
w: Well it goes like this the fourth, the fifth _ The mi-nor fall and the ma-jor lift
w: She tied you to her kitch-en chair _ _ She broke your throne and she cut your hair
w: I’ve seen your flag on the mar-ble arch _ And love is not a vic-to-ry march
w: But re-mem-ber when I moved in you _ And the ho-ly dove was mov-ing too
w: And it’s not a cry that you hear at night It’s not some-bod-y who’s seen the light
"Ab"e2 e e2 d "F7"e2 e f2 e | "Bbm"d d2 d3 d3 |]
w: The baf-fled king com-pos-ing hal-le-lu-jah _
w: And from your lips she drew the hal-le-lu-jah _
w: It’s a cold and it’s a bro-ken hal-le-lu-jah
w: And ev-ery breath we drew was hal-le-lu-jah _
w: It’s a cold and it’s a bro-ken hal-le-lu-jah`,
    },
    {
      name: "Chorus · return to the next verse",
      abc: `X:2
M:12/8
L:1/8
K:Db
F2 A | "Gb"B3 B6 B2 A | "Bbm"F3 F6 F2 A |
w: Hal-le-lu-jah, hal-le-lu-jah, hal-le-
"Gb"B3 B6 B2 A | "Db"F4 G F "Ab"E4 E2 |
w: lu-jah, hal-le-lu _ _ _ _
"Db"D6 "Bbm"z6 | "Db"z6 "Bbm"z3 |]
w: jah.`,
    },
    {
      name: "Outro · three calls and a held ending",
      abc: `X:3
M:12/8
L:1/8
K:Db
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
