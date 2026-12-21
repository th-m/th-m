import type { Song } from "../types";

export default {
  slug: "be-thou-my-vision",
  title: "Be Thou My Vision",
  credit: "Traditional Irish tune · Mary E. Byrne & Eleanor Hull",
  key: "D",
  capo: 0,
  meter: "3/4",
  bpm: 88,
  reference: {
    id: "DORM8ttY1ws",
    artist: "Robin Mark · Chet Valley Hymns and Songs",
    note: "Robin Mark sings in D, an octave below the staff. Enter around 0:12 at about 78 bpm. The chart adds a repeat of the last line for a live ending.",
  },
  sections: [
    {
      name: "Verse 1",
      lines: [
        "[D]Be Thou my [Bm]vision, O [G]Lord of my [D]heart",
        "[A]Naught be all else to me, [G]save that Thou [A]art",
        "[Bm]Thou my best [G]thought, by [D]day or by [G]night [A]",
        "[D]Waking or [Bm]sleeping, Thy [G]presence my [D]light.",
      ],
    },
    {
      name: "Verse 2",
      lines: [
        "[D]Be Thou my [Bm]wisdom, and [G]Thou my true [D]word",
        "[A]I ever with Thee, and [G]Thou with me, [A]Lord",
        "[Bm]Thou my great [G]Father, and [D]I Thy true [G]son; [A]",
        "[D]Thou in me [Bm]dwelling, and [G]I with Thee [D]one.",
      ],
    },
    {
      name: "Verse 3",
      lines: [
        "[D]Be Thou my [Bm]battle shield, [G]sword for the [D]fight",
        "[A]Be Thou my dignity, [G]Thou my [A]delight",
        "[Bm]Thou my soul’s [G]shelter, [D]Thou my high [G]tow’r: [A]",
        "[D]Raise Thou me [Bm]heav’nward, O [G]pow’r of my [D]pow’r.",
      ],
    },
    {
      name: "Verse 4",
      lines: [
        "[D]Riches I [Bm]heed not, nor [G]man’s empty [D]praise",
        "[A]Thou mine inheritance [G]now and al[A]ways:",
        "[Bm]Thou and Thou [G]only, [D]first in my [G]heart [A]",
        "[D]High King of [Bm]heaven, my [G]treasure Thou [D]art.",
      ],
    },
    {
      name: "Verse 5",
      lines: [
        "[D]High King of [Bm]heaven, my [G]vict’ry [D]won,",
        "[A]May I reach heaven’s joys, [G]O bright heaven’s [A]Sun!",
        "[Bm]Heart of my [G]own heart, what[D]ever be[G]fall, [A]",
        "[D]Still be my [Bm]vision, O [G]Ruler of [D]all.",
        "[D]Still be my [Bm]vision, O [G]Ruler of [D]all.",
      ],
    },
  ],
  rhythm: [
    { name: "Each verse · lines 1–2", bars: "D Bm G D A A G A", pattern: "D-DUDU", note: "Give the first beat weight. Brush the high strings on beats 2 and 3." },
    { name: "Each verse · lines 3–4", bars: "Bm G D G,G,A D Bm G D", pattern: "D-DUDU", note: "Hold G for two beats in bar 4 and change to A on beat 3." },
    { name: "Ending", bars: "D Bm G D", pattern: "D-D-D-", note: "Repeat the last line of verse 5. Let the last D ring for the full bar." },
  ],
  tab: [
    {
      name: "First and last lines",
      note: "Pluck six even eighths per bar. Use the thumb for the lowest note and hold each chord until the next downbeat.",
      text: `  D            Bm           G            D
e|------2-----|------2-----|------3-----|------2-----|
B|----3---3---|----3---3---|----0---0---|----3---3---|
G|--2-------2-|--4-------4-|--0-------0-|--2-------2-|
D|0-----------|------------|------------|0-----------|
A|------------|2-----------|------------|------------|
E|------------|------------|3-----------|------------|`,
    },
    {
      name: "Turn into the last line",
      note: "On the held word at the end of line 3, switch the bass from G to A on beat 3. Come home to D under the next word.",
      text: `  D            G       A    D
e|------2-----|------3-----|------2-----|
B|----3---3---|----0-----2-|----3---3---|
G|--2-------2-|--0---------|--2-------2-|
D|0-----------|------------|0-----------|
A|------------|--------0---|------------|
E|------------|3-----------|------------|`,
    },
  ],
  scoreNote: "Robin Mark sings an octave below this traditional melody. The repeat of the final line is optional.",
  score: [
    {
      name: "SLANE · all five verses",
      abc: `X:1
M:3/4
L:1/8
K:D
"D"D2 D2 (ED) | "Bm"B,2 A,2 B,2 | "G"D2 D2 E2 | "D"F6 |
w: 1.~Be Thou my _ vi-sion, O Lord of my heart
w: 2.~Be Thou my _ wis-dom, and Thou my true word
w: 3.~Be Thou my _ bat-tle shield, sword for the fight
w: 4.~Rich-es I _ heed not, nor man’s emp-ty praise
w: 5.~High King of _ heav-en, my vic- _ t’ry won,
"A"E2 E2 E2 | E2 F2 A2 | "G"B2 A2 F2 | "A"A6 |
w: Naught be all else to me, save that Thou art
w: I ev-er with Thee, and Thou with me, Lord
w: Be Thou my dig-ni-ty, Thou my de-light
w: Thou mine in-her-it-ance now and al-ways
w: May I reach heav-en’s joys, O bright heaven’s Sun!
"Bm"B2 (Bc) (dc) | "G"B2 A2 F2 | "D"A2 D2 C2 | "G"B,4 "A"A,2 |
w: Thou my _ best _ thought _ by day or by night _
w: Thou my _ great _ Fa-ther, and I Thy true son _
w: Thou my _ soul’s _ shel- _ ter, Thou my high tow’r _
w: Thou and _ Thou _ on- _ ly, first in my heart _
w: Heart of _ my _ own heart, what-ev-er be-fall _
"D"D2 F2 A2 | "Bm"(BA) F2 D2 | "G"E2 D2 D2 | "D"D6 |]
w: Wak-ing or sleep- _ ing, Thy pres-ence my light.
w: Thou in me dwell- _ ing, and I with Thee one.
w: Raise Thou me heav’n- _ ward, O pow’r of my pow’r.
w: High King of heav- _ en, my trea-sure Thou art.
w: Still be my vi- _ sion, O Rul-er of all.`,
    },
    {
      name: "Ending · repeat after verse 5",
      abc: `X:2
M:3/4
L:1/8
K:D
"D"D2 F2 A2 | "Bm"(BA) F2 D2 | "G"E2 D2 D2 | "D"!fermata!D6 |]
w: Still be my vi- _ sion, O Rul-er of all.`,
    },
  ],
} satisfies Song;
