import type { FollowMap, LineCue } from "./types";

function cavesVerse(s: number): LineCue[] {
  return [
    [s, 0, 0, 1],
    [s, 1, s === 0 ? 7 : 8, 9],
    [s, 2, 16, 17],
    [s, 3, 24, 25],
    [s, 4, 32, 33],
    [s, 5, 40, 41],
    [s, 6, s === 0 ? 47 : 48, 49],
    [s, 7, 55, 57],
  ];
}

function cavesPreChorus(s: number): LineCue[] {
  return [
    [s, 0, 1, 0, 8],
    [s, 1, 14, 16, 20, 22],
  ];
}

function cavesChorus(s: number): LineCue[] {
  return [
    [s, 0, 0, 0, 8, 16],
    [s, 1, 22, 24, 32],
    [s, 2, 36, 40, 48],
    [s, 3, 54, 56, 64, 72],
  ];
}

// Each verse uses a different lyric row on the same staff. Some rows skip
// one or both pickup notes before the first sung syllable.
function hallelujahVerse(
  s: number, first: number, fourth: number, fifth: number, sixth: number,
): LineCue[] {
  return [
    [s, 0, first, 3, 9],
    [s, 1, 14, 15, 21],
    [s, 2, 27, 27, 33, 39, 45],
    [s, 3, fourth, 51, 57, 60],
    [s, 4, fifth, 63, 69],
    [s, 5, sixth, 75, 81, 87],
  ];
}

const hallelujahChorus: LineCue[] = [
  [2, 0, 0, 3, 15],
  [2, 1, 24, 27, 39, 45, 51],
  [2, 2, 57, 57, 63, 69],
];

function outroCall(start: number): LineCue[] {
  return [
    [7, 0, start, start + 3, start + 15],
    [7, 1, start + 24, start + 27, start + 39, start + 45],
  ];
}

function maryVerse(s: number): LineCue[] {
  return [
    s === 4 ? [s, 0, 0, 0, 4, 12] : [s, 0, 0, 4, 12],
    s === 0 ? [s, 1, 19, 20, 28] : [s, 1, 19, 20, 28, 32],
    s === 0 ? [s, 2, 32, 32, 36, 44] : [s, 2, 32, 36, 44],
    [s, 3, 51, 52, 60, 64],
    [s, 4, 66, 68, 76],
    [s, 5, 83, 84, 88, 92],
    [s, 6, s === 1 ? 98 : 99, 100],
    s === 4 ? [s, 7, 114, 116, 124, 132] : [s, 7, s === 0 ? 115 : 114, 116, 124],
  ];
}

function silenceOpening(s: number): LineCue[] {
  return [
    [s, 0, 0, 0, 8],
    [s, 1, 16, 24],
    [s, 2, 32, 40, 44],
    [s, 3, 48, 56, 60],
  ];
}

export const ballads: FollowMap = {
  "as-the-world-caves-in": [
    cavesVerse(0), cavesPreChorus(1), cavesChorus(2),
    cavesVerse(3), cavesPreChorus(4), cavesChorus(5),
  ],
  hallelujah: [
    [[0, 0, 0, 0, 6, 12, 18]],
    hallelujahVerse(1, 2, 48, 62, 74),
    hallelujahChorus,
    hallelujahVerse(3, 0, 50, 62, 74),
    hallelujahChorus,
    hallelujahVerse(4, 3, 50, 62, 73),
    hallelujahChorus,
    hallelujahVerse(5, 0, 48, 61, 74),
    hallelujahChorus,
    hallelujahVerse(6, 2, 48, 62, 73),
    [
      ...outroCall(0), ...outroCall(48), ...outroCall(96),
      [7, 2, 144, 147, 159, 171, 183],
      [7, 3, 192, 195, 201, 207],
    ],
  ],
  "mary-did-you-know": [
    maryVerse(0),
    maryVerse(1),
    [
      // The interlude's vocal pickup starts over the E at the end of verse 2.
      [2, 0, -5, -4, 0],
      [2, 1, 8, 8, 16, 24, 28],
    ],
    [
      [3, 0, 0, 1, 9],
      [3, 1, 16, 17, 21, 25],
      [3, 2, 32, 33, 41],
      [3, 3, 48, 49, 57, 61],
    ],
    maryVerse(4),
    [
      [5, 0, 0, 0, 8, 16, 20, 24],
      [5, 1, 32, 32, 40, 48, 56],
    ],
  ],
  "the-sound-of-silence": [
    [[0, 0, 0, 0, 8], [1, 0, 16, 16, 20, 24, 28, 32, 36]],
    [
      ...silenceOpening(2),
      [2, 4, 64, 64, 80],
      [2, 5, 96, 96, 112, 120],
    ],
    [
      ...silenceOpening(3),
      [3, 4, 64, 64, 80],
      [3, 5, 96, 96, 104],
      [3, 6, 108, 112, 120],
    ],
    [
      ...silenceOpening(4),
      [4, 4, 64, 64, 80],
      [4, 5, 96, 96],
      [4, 6, 108, 112, 120],
    ],
    [
      ...silenceOpening(5),
      [5, 4, 64, 64, 80, 96, 104],
      [5, 5, 100, 112, 120],
    ],
    [
      ...silenceOpening(6),
      [6, 4, 64, 64],
      [6, 5, 72, 72, 88],
      [6, 6, 104, 104],
      [6, 7, 112, 120, 128],
    ],
  ],
};
