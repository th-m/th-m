import type { Song } from "../types";

// Two bars per lyric line. Verse 4 carries Bm over the bar line until
// “way”. Verse 6 delays the last bass climb until the second “going”.
const plan: NonNullable<Song["plan"]> = [0, 1, 0, 2, 0, 3, 0].map((pattern, section) => ({
  name: `Verse ${section + 1}`, score: section, rhythm: [pattern],
  cues: [
    [section, 0, 0, 0, 8, 12],
    [section, 1, 16, 16, 20, section === 3 ? 28 : 24],
    [section, 2, 32, 32, 40, 44],
    section === 5 ? [section, 3, 48, 48, 56, 60] : [section, 3, 48, 48, 52, 56],
  ],
}));
plan.push({ name: "Ending", score: 7, rhythm: [4, 5], cues: [[7, 0, 0, 0, 4, 8]] });

export default {
  slug: "going-home",
  title: "Going Home",
  credit: "Antonín Dvořák · William Arms Fisher · Chords by Set8",
  key: "G",
  capo: 0,
  meter: "4/4",
  bpm: 80,
  reference: {
    id: "PPvcUZAoQmM",
    artist: "Ricky Valadez feat. Blake Dastrup",
    note: "In G, no capo. The video uses different chords and adds a chorus. Follow the video score in Song resources, or play Melody at 80 BPM for the seven verses here. Mute the guitar to hear the tune alone.",
  },
  sections: [
    { name: "Verse 1", cue: "Softly, two bars per line", lines: [
      "[G]Going home, [D7]going [G]home",
      "[Am]I am [C]going [D]home",
      "[G]Quiet like, [B7]some still [G]day",
      "[Am]I am [D7]going [G]home",
    ] },
    { name: "Verse 2", cue: "Let the bass climb", lines: [
      "[C]It’s not far, [D7]just close [C]by",
      "[Am]Through an [Bm]open [C]door",
      "[Am]Work all done, [Bm]care laid [C]by",
      "[Am]Goin’ to [Bm]fear no [C]more",
    ] },
    { name: "Verse 3", lines: [
      "[G]Mother’s there ex[D7]pecting [G]me",
      "[Am]Father’s [C]waiting [D]too",
      "[G]Lots of faces [B7]gathered [G]there",
      "[Am]All the [D7]friends I [G]knew",
    ] },
    { name: "Verse 4", lines: [
      "[C]No more fear, [D7]no more [C]pain",
      "[Am]No more [Bm]stumbling by the [C]way",
      "[Am]No more longing [Bm]for the [C]day",
      "[Am]Going to [Bm]run no [C]more",
    ] },
    { name: "Verse 5", cue: "Return to the opening tune", lines: [
      "[G]Morning star [D7]light the [G]way",
      "[Am]Restless [C]dreams all [D]gone",
      "[G]Shadows gone, [B7]break of [G]day",
      "[Am]Real life [D7]has be[G]gun",
    ] },
    { name: "Verse 6", lines: [
      "[C]There’s no break, [D7]there’s no [C]end",
      "[Am]Just [Bm]living [C]on",
      "[Am]Wide awake, [Bm]with a [C]smile",
      "[Am]Going on and on, [Bm]going on and [C]on",
    ] },
    { name: "Verse 7", cue: "Quieter", lines: [
      "[G]Going home, [D7]going [G]home",
      "[Am]I am [C]going [D]home",
      "[G]Shadows gone, [B7]break of [G]day",
      "[Am]Real life [D7]has be[G]gun",
    ] },
    { name: "Ending", cue: "Hold the last G", lines: [
      "[Am]I’m just [D7]going [G]home",
    ] },
  ],
  rhythm: [
    { name: "Verses 1, 3, 5 and 7", bars: "G D7,G Am,C D G B7,G Am,D7 G", pattern: "B-P-B-P-",
      note: "Play the bass on one and three. Pinch the top three strings on two and four. Change on beat three in split bars." },
    { name: "Verse 2", bars: "C D7,C Am,Bm C Am Bm,C Am,Bm C", pattern: "BPPPBPPP",
      note: "Pick even eighths. Move the bass up the fifth string from open A to fret two for Bm and fret three for C." },
    { name: "Verse 4", bars: "C D7,C Am,Bm Bm,C Am Bm,C Am,Bm C", pattern: "BPPPBPPP",
      note: "Hold Bm across the bar line on “stumbling by the” and change to C on “way.”" },
    { name: "Verse 6", bars: "C D7,C Am,Bm C Am Bm,C Am Bm,C", pattern: "BPPPBPPP",
      note: "Wait until the second “going” for the final Bm. Land on C for the last “on.”" },
    { name: "Ending · after verse 7", bars: "Am,D7", pattern: "B-P-B-P-",
      note: "Return to the opening pinch for “I’m just going.”" },
    { name: "Final bar", bars: "G", pattern: "D-------", note: "Brush all six strings once and let “home” ring for four beats." },
  ],
  tab: [
    {
      name: "Opening · G to D7",
      note: "Alternate thumb and fingers. Keep the open D string under your thumb for the D7, then move back to low G.",
      text: `  G                D7      G
  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|----3-------3---|----2-------3---|
B|----0-------0---|----1-------0---|
G|----0-------0---|----2-------0---|
D|----------------|0---------------|
A|----------------|----------------|
E|3-------3-------|--------3-------|`,
    },
    {
      name: "Answer · Am to C to D",
      note: "Keep the first finger on the B string as you move from Am to C. Release it for the open D bass.",
      text: `  Am      C        D
  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|----0-------0---|----2-------2---|
B|----1-------1---|----3-------3---|
G|----2-------0---|----2-------2---|
D|----------------|0-------0-------|
A|0-------3-------|----------------|
E|----------------|----------------|`,
    },
    {
      name: "Through an open door · bass climb",
      note: "Start the Bm barre on beat three. On the next downbeat, move the bass up one fret and open the G string for C.",
      text: `  Am      Bm       C
  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|------0-------2-|------0---------|
B|----1-------3---|----1-------1---|
G|--2-------4-----|--0-------0---0-|
D|----------------|----------------|
A|0-------2-------|3-------3-------|
E|----------------|----------------|`,
    },
    {
      name: "Some still day · B7 to G",
      note: "Pick the first fret of the D string to bring out the D♯ in B7. Let it fall to the open D string as you return to G.",
      text: `  B7      G
  1 & 2 & 3 & 4 &
e|------2-------3-|
B|----0-------0---|
G|----2-------0---|
D|--1-------0-----|
A|2---------------|
E|--------3-------|`,
    },
    {
      name: "Ending · I’m just going home",
      note: "Pinch Am and D7, then brush the last G once. Keep your fingers down for the full measure.",
      text: `  Am      D7       G
  1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &
e|----0-------2---|3---------------|
B|----1-------1---|0---------------|
G|----2-------2---|0---------------|
D|--------0-------|0---------------|
A|0---------------|2---------------|
E|----------------|3---------------|`,
    },
  ],
  scoreNote: "Practice arrangement in G from the Largo of Dvořák’s New World Symphony. Sing an octave below the staff. Each line spans two bars. Follow verse 7 with the two-bar ending.",
  score: [
    { name: "Verse 1", abc: `X:1
M:4/4
L:1/8
K:G clef=treble-8
"G"B3 d d4 | "D7"B3 A "G"G4 | "Am"A3 B "C"d3 B | "D"A8 |
w: Go-ing home, go-ing home I am go-ing home
"G"B3 d d4 | "B7"B3 A "G"G4 | "Am"A3 B "D7"A3 G | "G"G8 |]
w: Qui-et like, some still day I am go-ing home` },
    { name: "Verse 2", abc: `X:2
M:4/4
L:1/8
K:G clef=treble-8
"C"e3 g g4 | "D7"f2 d2 "C"e4 | "Am"e3 g "Bm"f2 d2 | "C"e8 |
w: It’s not far, just close by Through an o-pen door
"Am"e3 g g4 | "Bm"f2 d2 "C"e4 | "Am"e g g2 "Bm"f2 d2 | "C"e8 |]
w: Work all done, care laid by Go-in’ to fear no more` },
    { name: "Verse 3", abc: `X:3
M:4/4
L:1/8
K:G clef=treble-8
"G"B3 d d2 d2 | "D7"B3 A "G"G4 | "Am"A3 B "C"d3 B | "D"A8 |
w: Moth-er’s there ex-pect-ing me Fa-ther’s wait-ing too
"G"B3 d d2 d2 | "B7"B3 A "G"G4 | "Am"A3 B "D7"A3 G | "G"G8 |]
w: Lots of fa-ces gath-ered there All the friends I knew` },
    { name: "Verse 4", abc: `X:4
M:4/4
L:1/8
K:G clef=treble-8
"C"e3 g g4 | "D7"f2 d2 "C"e4 | "Am"e2 g2 "Bm"f2 d2 | e2 c2 "C"(d2 B2) |
w: No more fear, no more pain No more stum-bling by the way _
"Am"e2 g2 f2 d2 | "Bm"e2 c2 "C"(d2 B2) | "Am"e g g2 "Bm"f2 d2 | "C"e8 |]
w: No more long-ing for the day _ Go-ing to run no more` },
    { name: "Verse 5", abc: `X:5
M:4/4
L:1/8
K:G clef=treble-8
"G"B3 d d4 | "D7"B3 A "G"G4 | "Am"A3 B "C"d3 B | "D"A8 |
w: Morn-ing star light the way Rest-less dreams all gone
"G"B3 d d4 | "B7"B3 A "G"G4 | "Am"A3 B "D7"A3 G | "G"G8 |]
w: Shad-ows gone, break of day Real life has be-gun` },
    { name: "Verse 6", abc: `X:6
M:4/4
L:1/8
K:G clef=treble-8
"C"e3 g g4 | "D7"f2 d2 "C"e4 | "Am"e4 "Bm"f2 d2 | "C"e8 |
w: There’s no break, there’s no end Just liv-ing on
"Am"e3 g g4 | "Bm"f2 d2 "C"e4 | "Am"e g g e f4 | "Bm"f d f d "C"e4 |]
w: Wide a-wake, with a smile Go-ing on and on, go-ing on and on` },
    { name: "Verse 7", abc: `X:7
M:4/4
L:1/8
K:G clef=treble-8
"G"B3 d d4 | "D7"B3 A "G"G4 | "Am"A3 B "C"d3 B | "D"A8 |
w: Go-ing home, go-ing home I am go-ing home
"G"B3 d d4 | "B7"B3 A "G"G4 | "Am"A3 B "D7"A3 G | "G"G8 |]
w: Shad-ows gone, break of day Real life has be-gun` },
    { name: "Ending", abc: `X:8
M:4/4
L:1/8
K:G clef=treble-8
"Am"A3 B "D7"A3 G | "G"!fermata!G8 |]
w: I’m just go-ing home` },
  ],
  plan,
} satisfies Song;
