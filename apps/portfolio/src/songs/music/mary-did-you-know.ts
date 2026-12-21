import type { Song } from "../types";

export default {
  slug: "mary-did-you-know",
  labels: ["christmas"],
  title: "Mary, Did You Know?",
  credit: "Mark Lowry & Buddy Greene",
  key: "Am",
  capo: 0,
  meter: "4/4",
  bpm: 85,
  reference: {
    id: "4CsvuU0VaeQ",
    artist: "The Worship Portal",
    note: "Instrumental backing in A minor. Sing the four pickup notes around 0:27, landing on Am at 0:28. The track adds four bars after verse 1 and goes straight from verse 2 to the bridge. The staff gives a suggested vocal line.",
  },
  sections: [
    {
      name: "Verse 1",
      lines: [
        "Mary, did you [Am]know that your [G]baby boy",
        "Would [Dm7]someday walk on [Esus]water?",
        "[E]Mary, did you [Am]know that your [G]baby boy",
        "Would [Dm7]save our sons and [Esus]daughters? [E]",
        "Did you [Dm7]know that your ba[G]by boy",
        "Has [C]come to [G/B]make you [Am]new?",
        "This [Dm7]child that you’ve delivered",
        "Will [Esus]soon deliver [E]you.",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "Mary, did you [Am]know that your [G]baby boy",
        "Will [Dm7]give sight to a [Esus]blind man? [E]",
        "Mary, did you [Am]know that your [G]baby boy",
        "Would [Dm7]calm the storm with [Esus]his hand? [E]",
        "Did you [Dm7]know that your ba[G]by boy",
        "Has [C]walked where [G/B]angels [Am]trod?",
        "When you’ve [Dm7]kissed your little baby",
        "Then you’ve [Esus]kissed the face of [E]God.",
      ],
    },
    {
      name: "Interlude",
      lines: ["Oh [E]Mary, did you [Am]know?", "[G] [Dm7] [Esus] [E]"],
    },
    {
      name: "Bridge",
      lines: [
        "The [F]blind will see, the [G]deaf will hear",
        "The [C]dead will [G/B]live a[Am]gain",
        "The [F]lame will leap, the [G]dumb will speak",
        "The [Am]praises of the [Esus]Lamb [E]",
      ],
    },
    {
      name: "Verse 3",
      cue: "Unaccompanied pickup",
      lines: [
        "[N.C.]Mary, did you [Am]know that your [G]baby boy",
        "Is [Dm7]Lord of all [Esus]creation? [E]",
        "Mary, did you [Am]know that your [G]baby boy",
        "Will [Dm7]one day rule the [Esus]nations? [E]",
        "Did you [Dm7]know that your ba[G]by boy",
        "Was [C]heaven’s [G/B]perfect [Am]Lamb?",
        "This [Dm7]sleeping child you’re holding",
        "Is the [Esus]great “[E]I [Am]Am”?",
      ],
    },
    {
      name: "Outro",
      lines: ["[G] [Dm7] [E7sus] [E7] [Am]", "[G] [Dm7] [Esus] [E]"],
    },
  ],
  rhythm: [
    { name: "Verses · first half", bars: "Am G Dm7 Esus,E Am G Dm7 Esus,E", pattern: "BPPPBPPP", note: "The second question begins over E. Keep the bass steady on 1 and 3." },
    { name: "Verses · second half", bars: "Dm7 G C,G/B Am Dm7 Dm7 Esus E", pattern: "BPPPBPPP", note: "Walk the bass down C–B–A. In verse 3, resolve to Am on the last word before the outro." },
    { name: "Interlude · after verse 2", bars: "Am G Dm7 Esus,E", pattern: "D-DU-UDU" },
    { name: "Bridge", bars: "F G C,G/B Am F G Am Esus,E", pattern: "D-DU-UDU", note: "Let the E fade. Sing the verse 3 pickup alone." },
    { name: "Outro · after the final Am", cueFreeName: "Outro", bars: "G Dm7 E7sus,E7 Am G Dm7 Esus E", pattern: "B-D-B-D-", note: "Let the last E ring." },
  ],
  tab: [
    {
      name: "Verse · opening questions",
      note: "Play the bass on 1 and 3. Keep the top E open over Am, then bring out the F over Dm7. Release the suspended A to G♯ in the last bar.",
      text: `  Am               G                Dm7
e|------0---------|------3---------|------1---------|
B|----1-------1---|----0-------0---|----1-------1---|
G|--2-------2---2-|--0-------0---0-|--2-------2---2-|
D|--------2-------|--------0-------|0-------0-------|
A|0---------------|----------------|----------------|
E|----------------|3---------------|----------------|

  Esus    E
e|------0-------0-|
B|----0-------0---|
G|--2-------1-----|
D|----------------|
A|----------------|
E|0-------0-------|`,
    },
    {
      name: "Verse and bridge · walking bass",
      note: "Drop the fifth string one fret at a time. Keep your index finger near the first fret of the second string for the return to Am.",
      text: `  C       G/B      Am
e|------0-------3-|------0---------|
B|----1-------0---|----1-------1---|
G|--0-------0-----|--2-------2---2-|
D|----------------|--------2-------|
A|3-------2-------|0---------------|
E|----------------|----------------|`,
    },
    {
      name: "Outro · suspended seventh",
      note: "Pluck the bass and answer with a soft brush. Keep the third fret on the B string for both E chords, then resolve to Am.",
      text: `  E7sus   E7       Am
e|----0-------0---|----0-------0---|
B|----3-------3---|----1-------1---|
G|----2-------1---|----2-------2---|
D|----------------|--------2-------|
A|----------------|0---------------|
E|0-------0-------|----------------|`,
    },
  ],
  scoreNote: "Instrumental backing. This suggested vocal line is in A minor. Allow four extra bars after verse 1 and go straight from verse 2 to the bridge when playing along.",
  score: [
    {
      name: "Verses 1–3 · first two questions",
      abc: `X:1
M:4/4
L:1/8
K:Am
A,B,CD | "Am"E6 A,E | "G"D2 CB,-B,3 A, | "Dm7"A,2 B,2 C2 D2 | "Esus"C2 B,2 "E"A,B,CD |
w: 1.~Ma-ry, did you know that your ba-by boy _ would some-day walk on wa-ter? Ma-ry, did you
w: 2.~Ma-ry, did you know that your ba-by boy _ will give sight to a blind man? Ma-ry, did you
w: 3.~Ma-ry, did you know that your ba-by boy _ is Lord of all cre-a-tion? Ma-ry, did you
"Am"E6 A,E | "G"D2 CB,-B,3 A, | "Dm7"A,2 B,2 C2 D2 | "Esus"F2 E2-"E"E2 EA ||
w: know that your ba-by boy _ would save our sons and daugh-ters? _ Did you
w: know that your ba-by boy _ would calm the storm with His hand? _ Did you
w: know that your ba-by boy _ will one day rule the na-tions? _ Did you`,
    },
    {
      name: "Verse 1 · third question and ending",
      abc: `X:2
M:4/4
L:1/8
K:Am
"Dm7"A6 Ac | "G"B2 AG-G3 F | "C"E2 E2 "G/B"E2 G2 | "Am"A6 z E |
w: know that your ba-by boy _ has come to make you new? This
"Dm7"F2 ED-D2 C2 | D2 E-E3 z F | "Esus"E3 F E2 F2 | "E"E4 ||
w: child that you’ve _ de-liv-ered _ will soon de-liv-er you.`,
    },
    {
      name: "Verse 2 · ending and interlude",
      abc: `X:3
M:4/4
L:1/8
K:Am
"Dm7"A6 Ac | "G"B2 AG-G3 F | "C"E2 E2 "G/B"E2 G2 | "Am"A6 EF |
w: know that your ba-by boy _ has walked where an-gels trod? When you’ve
"Dm7"F2 ED-D2 C2 | D2 E-E3 FF | "Esus"E3 F E2 F2 | "E"E3 E A,B,CD |
w: kissed your lit- _ tle ba-by _ then you’ve kissed the face of God. Oh Ma-ry, did you
"Am"E8 | "G"z8 | "Dm7"z8 | "Esus"z4 "E"z3 ||
w: know?`,
    },
    {
      name: "Bridge · return to the opening for verse 3",
      abc: `X:4
M:4/4
L:1/8
K:Am
G | "F"A2 A A3 z A | "G"B2 B B3 z B | "C"c2 B2 "G/B"A2 GA- | "Am"A6 z G |
w: The blind will see, the deaf will hear, the dead will live a-gain. _ The
"F"A2 A A3 z A | "G"B2 B B3 z B | "Am"c2 d2 e2 f2 | "Esus"e4-"E"e4 ||
w: lame will leap, the dumb will speak the prais-es of the Lamb. _`,
    },
    {
      name: "Verse 3 · ending and outro",
      abc: `X:5
M:4/4
L:1/8
K:Am
"Dm7"A6 Bc | "G"B2 AG-G3 F | "C"E2 F2 "G/B"c2 B2 | "Am"A6 z E |
w: know that your ba-by boy _ was heav-en’s per-fect Lamb? This
"Dm7"F2 ED-D2 CD- | D E3 z2 EF | "Esus"E8 | "E"^G6 (GA) | "Am"A8 |
w: sleep-ing child _ you’re hold- _ ing is the great “I _ _ Am”?
"G"z8 | "Dm7"z8 | "E7sus"z4 "E7"z4 | "Am"z8 |
"G"z8 | "Dm7"z8 | "Esus"z8 | "E"z8 |]`,
    },
  ],
} satisfies Song;
