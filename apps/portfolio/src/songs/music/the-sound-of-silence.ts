import type { Song } from "../types";

export default {
  slug: "the-sound-of-silence",
  title: "The Sound of Silence",
  credit: "Paul Simon · Disturbed version",
  key: "F♯m",
  capo: 0,
  meter: "4/4",
  bpm: 86,
  reference: {
    id: "u9Dg-g7t2l4",
    artist: "Disturbed",
    note: "Keep time with the opening piano. The vocal starts low and rises an octave. Let the voice lead the break in the last verse.",
  },
  sections: [
    {
      name: "Intro", cue: "Pick twice",
      lines: [
        "[F#m] [F#m]",
      ],
    },
    {
      name: "Pre-verse", cue: "Two beats per chord",
      lines: [
        "[D] [A] [D] [A] [D] [A]",
      ],
    },
    {
      name: "Verse 1", cue: "Softly",
      lines: [
        "[F#m]Hello darkness, my old [E]friend",
        "I’ve come to talk with you [F#m]again",
        "Because a vision [D]softly creep[A]ing",
        "Left its seeds while I [D]was sleep[A]ing",
        "And the [D]vision that was planted in my [A]brain",
        "Still re[F#m]mains within the [E]sound of [F#m]silence",
      ],
    },
    {
      name: "Verse 2", cue: "Add bass",
      lines: [
        "[F#m]In restless dreams I walked [E]alone",
        "Narrow streets of cobble[F#m]stone",
        "’Neath the halo of a [D]street [A]lamp",
        "I turned my collar to the [D]cold and [A]damp",
        "When my [D]eyes were stabbed by the flash of a neon [A]light",
        "That split the [F#m]night [A]",
        "And touched the [E]sound of [F#m]silence",
      ],
    },
    {
      name: "Verse 3", cue: "Raise the melody",
      lines: [
        "[F#m]And in the naked light I [E]saw",
        "Ten thousand people, maybe [F#m]more",
        "People talking with[D]out speak[A]ing",
        "People hearing with[D]out lis[A]tening",
        "People writing [D]songs that voices never [A]share",
        "And no one [F#m]dare",
        "Disturb the [E]sound of [F#m]silence",
      ],
    },
    {
      name: "Verse 4", cue: "Full chords",
      lines: [
        "[F#m]Fools said I, you do not [E]know",
        "Silence like a cancer [F#m]grows",
        "Hear my words that I [D]might teach [A]you",
        "Take my arms that I [D]might reach [A]you",
        "But my [D]words like silent raindrops [A]fell [F#m] [A]",
        "And echoed in the [E]wells of [F#m]silence",
      ],
    },
    {
      name: "Verse 5", cue: "Last verse",
      lines: [
        "[F#m]And the people bowed and [E]prayed",
        "To the neon God they [F#m]made",
        "And the sign flashed out [D]its warn[A]ing",
        "And the words that it [D]was form[A]ing",
        "[N.C.]And the sign said",
        "The [D]words of the prophets are written on the subway [A]walls",
        "And tenement [F#m]halls",
        "And whispered in the [E]sound of [F#m]silence",
      ],
    },
  ],
  rhythm: [
    {
      name: "Intro and pre-verse",
      bars: "F#m F#m D,A D,A D,A",
      pattern: "BPPPBPPP",
      note: "Play just once. Pluck evenly, moving to A on beat 3 of each split bar.",
    },
    {
      name: "Every verse · bars 1–8",
      bars: "F#m E E F#m F#m D,A A D,A",
      pattern: "BPPPBPPP",
      note: "Keep the same eight bars for every verse. Switch to full strokes as the voice grows.",
    },
    {
      name: "Verses 1 and 3 · bars 9–16",
      bars: "D D A A F#m F#m E F#m",
      pattern: "B-D-B-DU",
      note: "Give each pair of bars room to swell. Finish softly before starting the next verse.",
    },
    {
      name: "Verses 2 and 4 · bars 9–16",
      bars: "D D A A F#m A E F#m",
      pattern: "D-DUD-DU",
      note: "Return briefly to A in bar 14.",
    },
    {
      name: "Verse 5 · break and ending",
      bars: "N.C. D D A A F#m F#m E F#m",
      pattern: "D-D-D-D-",
      note: "Rest for the vocal cue before D. Broaden the final two bars and leave the last F♯ minor ringing.",
    },
  ],
  tab: [
    {
      name: "Opening figure",
      note: "Repeat the first bar, then play the D to A change three times. Let the ringing high string carry the line.",
      text: `    F#m              D       A
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |----4---5---4---|----2-------0---|
B |------7-------7-|--3---3---2---2-|
G |--6-------------|----------------|
D |4-------4-------|0---------------|
A |----------------|--------0-------|
E |----------------|----------------|`,
    },
    {
      name: "Verse · low register",
      note: "Play the F♯ minor barre at fret 2, then release it for open E. Alternate the root with the fifth on beat 3.",
      text: `    F#m              E
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |------2---------|------0---------|
B |----2-------2---|----0-------0---|
G |--2-------2---2-|--1-------1---1-|
D |----------------|----------------|
A |--------4-------|--------2-------|
E |2---------------|0---------------|`,
    },
    {
      name: "Optional piano answer",
      note: "Use this short high figure over the last two bars between verses. Move the first finger from fret 7 to fret 9 for the final pair.",
      text: `    E                F#m
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |--9-7-9-----7---|--9-----9-------|
B |7-------9-------|10--9-----7-----|
G |----------------|----------------|
D |----------------|----------------|
A |----------------|----------------|
E |----------------|----------------|`,
    },
  ],
  scoreNote: "The recording starts on F♯2, an octave below the tenor part. Move up to the tenor line as the song builds. The final break and ending are suggested.",
  score: [
    {
      name: "Every verse · opening eight bars",
      abc: `X:1
M:4/4
L:1/8
K:F#m clef=treble-8
"F#m"F F2 A2 A ce | "E"B B4 z3 | EE G G2 G BB | "F#m"A6 z2 |
w: 1.~Hel-lo dark-ness, my old friend _ I’ve come to talk with you a-gain
w: 2.~In rest-less dreams I walked a-lone Nar-row streets of cob-ble-stone _
w: 3.~And in the na-ked light I saw Ten thou-sand peo-ple, may-be more
w: 4.~Fools said I, you do not know _ Si-lence like a can-cer grows _
w: 5.~And the peo-ple bowed and prayed _ To the ne-on God they made _
AA Ac c2 ee | "D"f3 f "A"e3 z | "A"AA Ac c2 ee | "D"f3 f "A"e3 z |
w: Be-cause a vi-sion _ soft-ly creep-ing Left its seeds _ while I _ was sleep-ing
w: ’Neath the ha-lo of a _ street _ lamp I turned my col-lar to the cold and damp
w: Peo-ple talk-ing _ with _ out speak-ing Peo-ple hear-ing _ with-out lis-ten-ing
w: Hear my words _ that I _ might teach you Take my arms _ that I _ might reach you
w: And the sign _ flashed out _ its warn-ing And the words _ that it _ was form-ing`,
    },
    {
      name: "Verses 1–4 · second half",
      abc: `X:2
M:4/4
L:1/8
K:F#m clef=treble-8
"D"A2 A2 f2 ff | f2 g a3 aa | "A"g f3 e4- | e4 z4 |
w: And the vi-sion that was plant-ed in my brain _ _ _
w: When my eyes were stabbed by the flash of a ne-on light _
w: Peo-ple writ-ing songs that voi-ces nev-er share _ _ _
w: But my words like si-lent rain-drops fell _ _ _ _ _
"F#m"f3 e c4 | "^A in 2 and 4""F#m"z2 A2 A2 AA | "E"e4 G2 A2 | "F#m"F6 z2 |]
w: Still re-mains with-in the sound of si-lence _
w: That split the night And touched the sound of si-lence
w: And no one dare Dis-turb the sound of si-lence
w: * * And ech-oed in the wells of si-lence`,
    },
    {
      name: "Verse 5 · suggested break and ending",
      abc: `X:3
M:4/4
L:1/8
K:F#m clef=treble-8
"N.C."A2 A2 c2 !fermata!e2 | "D"AA ff ff ff | f2 g2 a2 aa |
w: And the sign said The words of the proph-ets are writ-ten on the sub-way
"A"a2 g2 f2 e2 | e6 z2 | "F#m"AA f2 e2 c2 |
w: walls _ _ _ _ And ten-e-ment halls
"F#m"c4 AA AA | "E"e4 G2 A2 | "F#m"!fermata!F8 |]
w: And whis-pered in the sound of si-lence`,
    },
  ],
} satisfies Song;
