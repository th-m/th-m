import type { Song } from "../types";

export default {
  slug: "as-the-world-caves-in",
  title: "As the World Caves In",
  credit: "Matt Maltese · Sarah Cothran version",
  key: "G",
  capo: 0,
  meter: "4/4",
  bpm: 62,
  reference: {
    id: "SqDjQPoJxiw",
    artist: "Sarah Cothran",
    note: "Start singing just before the first G. Listen for the climb into the chorus at 0:43. Hold Cmaj7 for two beats before verse 2 at about 1:20. The last chorus follows the first, with a suggested held ending.",
  },
  sections: [
    {
      name: "Verse 1", cue: "Light downstrokes",
      lines: [
        "My [G]feet are aching",
        "And your [C]back is pretty tired",
        "And we’ve [G]drunk a couple bottles, babe",
        "And [C6]set our grief aside",
        "The [G]papers say it’s doomsday",
        "The [C]button has been pressed",
        "We’re gonna [G]nuke each other up boys",
        "’Til old [C6]Satan stands impressed",
      ],
    },
    {
      name: "Pre-chorus", cue: "Walk the bass down",
      lines: [
        "[Am]And here it is, our [B7]final night alive",
        "And as the [Em]earth burns [Em/D#]to the [G/D]ground",
      ],
    },
    {
      name: "Chorus", cue: "Then verse 2",
      lines: [
        "Oh [C#m7b5]girl it’s [Cmaj7]you that I [Cmmaj7]lie with",
        "As the [G]atom bomb [B7]locks in",
        "Oh, girl it’s [Cmaj7]you I watch [Cmmaj7]TV with",
        "As the [G]world, as the [B7]world caves [Cmaj7]in",
      ],
    },
    {
      name: "Verse 2", cue: "Pick softly again",
      lines: [
        "You [G]put your finest suit on",
        "I [C]paint my fingernails",
        "Oh we’re [G]going out in style babe",
        "And [C6]everything’s on sale",
        "We [G]creep up on extinction",
        "I [C]pull your arms right in",
        "I [G]weep and say goodnight love",
        "While my [C6]organs pack it in",
      ],
    },
    {
      name: "Pre-chorus", cue: "Same bass descent",
      lines: [
        "[Am]And here it is, our [B7]final night alive",
        "And as the [Em]earth burns [Em/D#]to the [G/D]ground",
      ],
    },
    {
      name: "Final chorus", cue: "Sustain the last chord",
      lines: [
        "Oh [C#m7b5]girl it’s [Cmaj7]you that I [Cmmaj7]lie with",
        "As the [G]atom bomb [B7]locks in",
        "Oh, girl it’s [Cmaj7]you I watch [Cmmaj7]TV with",
        "As the [G]world, as the [B7]world caves [Cmaj7]in",
      ],
    },
  ],
  rhythm: [
    {
      name: "Verses 1 and 2",
      bars: "G C G C6 G C G C6",
      pattern: "D-DDD-DD",
      note: "Use light downstrokes. Accent beats 1 and 3.",
    },
    {
      name: "Pre-chorus",
      bars: "Am B7 Em,Em,Em/D#,G/D",
      pattern: "B-P-B-P-",
      note: "On bar 3, pick E twice, then D♯ and D. Land on C♯ as the chorus starts.",
    },
    {
      name: "Both choruses",
      bars: "C#m7b5 Cmaj7 Cmmaj7 G B7 Cmaj7 Cmmaj7 G B7 Cmaj7",
      pattern: "D-DDD-DD",
      note: "Keep the B string open through the first three bars. Give the last Cmaj7 two beats before verse 2 and let it ring at the end.",
    },
  ],
  tab: [
    {
      name: "Verse · open strings",
      note: "Play the two bars twice. On the second pass, fret the G string at 2 over C to make C6.",
      text: `    G                C
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |--------3-------|--------0-------|
B |------0---0-----|------1---1-----|
G |----0-------0---|----0-------0---|
D |--0-----------0-|--2-----------2-|
A |----------------|3---------------|
E |3---------------|----------------|`,
    },
    {
      name: "Pre-chorus · descending bass",
      note: "Start on beat 1 of bar 3. Keep G and B open while the thumb walks down the fourth and fifth strings.",
      text: `    Em   Em/D#  G/D  C#m7b5
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |----------------|--------0-------|
B |------0---0---0-|------0---0-----|
G |--0-------------|----0-------0---|
D |2---2---1---0---|--2-----------2-|
A |----------------|4---------------|
E |----------------|----------------|`,
    },
    {
      name: "Chorus · major to minor",
      note: "Move the second fret on the D string down one fret. Let the B string ring through the change.",
      text: `    Cmaj7            Cmmaj7
    1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e |----------------|----------------|
B |------0-------0-|------0-------0-|
G |----0-------0---|----0-------0---|
D |--2-------2-----|--1-------1-----|
A |3-------3-------|3-------3-------|
E |----------------|----------------|`,
    },
  ],
  scoreNote: "Take the pickup into verse 2 on the last eighth of the short bar. For the final chorus, repeat the first melody and hold “in.”",
  score: [
    {
      name: "Verse 1 · eighth-note pickup",
      abc: `X:1
M:4/4
L:1/8
K:G
C | "G"D2 B, D B,2 B,D | "C"C2 C C B, C z B,/B,/ |
w: My feet are ach-ing And your back is pret-ty tired And we’ve
"G"B, A,/B,/ B, B, B, B,2 B, | "C6"A, A, A, A, A,2 z B, |
w: drunk a cou-ple bot-tles, babe And set our grief a-side The
"G"D2 B,D E D D B, | "C"D C C B, C2 B, A,/B,/ |
w: pa-pers say it’s dooms-day The but-ton has been pressed We’re gon-na
"G"B,A, B,A, B,B, A,B, | "C6"B,A, G,A, A,3 z |]
w: nuke each oth-er up boys ’Til old Sa-tan stands im-pressed`,
    },
    {
      name: "Pre-chorus · both verses",
      abc: `X:2
M:4/4
L:1/8
K:G
"Am"z B, C B, C3 B, | "B7"B, ^D B,/A,/ B, A,2 B, A,/B,/ |
w: And here it is, our fi-nal night a-live _ And as the
"Em"B,2 E2 "Em/D#"F G "G/D"G2 |]
w: earth burns to the ground`,
    },
    {
      name: "Chorus · after both verses",
      abc: `X:3
M:4/4
L:1/8
K:G
"C#m7b5"B,2 E2 (F2 G2) | "Cmaj7"B6 G2 | "Cmmaj7"B2 A3 G A A |
w: Oh girl it’s _ you that I lie with As the
"G"B6 GG | "B7"B2 A2 B A B2 | "Cmaj7"G4-G A c B |
w: at-om bomb locks in Oh girl it’s you _ _ I watch
"Cmmaj7"B2 A3 c d B | "G"B6 BB | "B7"B4 A3 B | [M:2/4]"Cmaj7"G3 |]
w: T-V with As the world, as the world caves _ in`,
    },
    {
      name: "Verse 2 · repeat pre-chorus and chorus",
      abc: `X:4
M:4/4
L:1/8
K:G
B, | "G"D2 B,D E D B,D | "C"C2 B, C C C2 B,/B,/ |
w: You put your fin-est suit on I paint my fin-ger-nails Oh we’re
"G"B,A, B,B, B, B,2 B, | "C6"A,A, A,A, A,2 z B, |
w: go-ing out in style babe And ev-ery-thing’s on sale We
"G"D2 B,D E D D B, | "C"C2 C C B, C2 B, |
w: creep up on ex-tinc-tion I pull your arms right in I
"G"B,A, B,A, B,B, A,B, | "C6"B,A, G,A, A,3 z |]
w: weep and say good-night love While my or-gans pack it in`,
    },
  ],
} satisfies Song;
