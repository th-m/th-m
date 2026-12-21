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
    note: "Enter on G after the pickup. Follow the bass down by semitones into each chorus.",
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
      note: "Keep the B string open through the first three bars. Strike the final Cmaj7 once and sustain.",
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
  score: [
    {
      name: "Verses 1 and 2 · melody",
      abc: `X:1
M:4/4
L:1/8
K:G
D | "G"D D2 D D2 B,D | "C"DC C/B,/ C3 A,B, |
w: 1.~My feet are ach-ing _ _ And your back is pret-ty tired
w: 2.~You put your fin-est suit on I paint my fin-ger-nails _
"G"(3B,A,B, A,B, A,B,B, B, | "C6"B,A, G, A,3 B,B, |
w: And we’ve drunk a cou-ple bot-tles, babe And set our grief a-side
w: Oh we’re go-ing out in style babe _ And ev-ery-thing’s on sale
"G"B,D D2 B, E D2 | "C"DC C2 B, C B,A, |
w: The pa-pers say it’s dooms-day The but-ton has been pressed
w: We creep up on ex-tinc-tion I pull your arms right in
"G"B,/D/D DD B,D B,D | "C6"C B, A, B, A, B, A,2 |]
w: We’re gon-na nuke each oth-er up boys ’Til old Sa-tan stands im-pressed
w: I weep and say good-night love _ _ While my or-gans pack it in`,
    },
    {
      name: "Pre-chorus · melody",
      abc: `X:2
M:4/4
L:1/8
K:G
"Am"C E E D E3 F | "B7"F A G F ^D2 B,C |
w: And here it is, our fi-nal night a-live And as the
"Em"E2 EG "Em/D#"F2 "G/D"G A |
w: earth burns to the ground _`,
    },
    {
      name: "Chorus · melody",
      abc: `X:3
M:4/4
L:1/8
K:G
"C#m7b5"E4 F2 GA | "Cmaj7"B6 cB | "Cmmaj7"G2 B2 A3 G |
w: Oh girl it’s you that I lie with _ As the
"G"B6 GA | "B7"B3 A A2 GB | "Cmaj7"G4-G cBA |
w: at-om bomb locks in _ Oh, girl it’s you I watch _
"Cmmaj7"B3 A3 GA | "G"B6 GA | "B7"B3 A2 GF E- | "Cmaj7"!fermata!E8 |]
w: T-V with As the world, as the world caves in _ _`,
    },
  ],
} satisfies Song;
