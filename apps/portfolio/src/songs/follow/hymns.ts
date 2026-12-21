import type { FollowMap, LineCue } from "./types";

// Both openings occupy one eighth, including the triplet in verse two.
function awesomeVerse(section: 0 | 2): LineCue[] {
  return [
    [section, 0, 0, 1],
    [section, 1, 8, 9, 11, 13],
    [section, 2, 16, 17],
    [section, 3, 24, 25, 27, 29],
    [section, 4, 33, 33, 37],
    [section, 5, 40, 41, 45, 46, 47],
    [section, 6, 49, 49, 53],
    [section, 7, section === 0 ? 57 : 56, 57, 59, 61],
  ];
}

function awesomeChorus(section: 1 | 3): LineCue[] {
  return [
    [section, 0, 0, 1, 5],
    [section, 1, 8, 9, 13],
    [section, 2, 16, 17, 21],
    [section, 3, 24, 25, 27, 29],
  ];
}

function visionVerse(section: number): LineCue[] {
  return [
    [section, 0, 0, 0, 6, 12, 18],
    [section, 1, 24, 24, 36, 42],
    [section, 2, 48, 48, 54, 60, 66, 70],
    [section, 3, 72, 72, 78, 84, 90],
  ];
}

const amazedChorus: LineCue[] = [
  [1, 0, 0, 0, 6],
  [1, 1, 12, 12, 18],
  [1, 2, 24, 24, 30, 32],
  [1, 3, 36, 36, 38, 40, 42],
];

function silentVerse(section: number): LineCue[] {
  return [
    [section, 0, 0, 0],
    [section, 1, 24, 24, 36],
    [section, 2, 48, 48, 60],
    [section, 3, 72, 72, 84],
    [section, 4, 96, 96, 108],
    // Only verse two prints the sustained G at the start of the last line.
    section === 1 ? [section, 5, 120, 120, 126, 132] : [section, 5, 120, 126, 132],
  ];
}

export const hymns: FollowMap = {
  "awesome-god": [awesomeVerse(0), awesomeChorus(1), awesomeVerse(2), awesomeChorus(3)],
  "be-thou-my-vision": [
    ...[0, 1, 2, 3, 4].map(visionVerse),
    [[4, 4, 0, 0, 6, 12, 18]],
  ],
  "i-stand-all-amazed": [
    [
      [0, 0, 0, 2, 8, 14, 20],
      [0, 1, 25, 26, 32],
      [0, 2, 38, 38, 44],
      [0, 3, 49, 50],
      [0, 4, 64, 68],
      [0, 5, 73, 74],
      [0, 6, 90, 92],
    ],
    amazedChorus,
    [
      [2, 0, 0, 2, 8, 14],
      [2, 1, 16, 20],
      [2, 2, 25, 26, 32, 38],
      [2, 3, 42, 44],
      // The D printed above “love” sounds on “such” in the next line.
      [2, 4, 49, 50, 68],
      [2, 5, 64],
      [2, 6, 73, 74],
      [2, 7, 88, 92],
    ],
    amazedChorus,
    [
      [3, 0, 0, 2, 8],
      [3, 1, 14, 14, 20],
      [3, 2, 25, 26, 32, 38],
      [3, 3, 42, 44],
      [3, 4, 49, 50],
      [3, 5, 64, 68],
      [3, 6, 73, 74],
      [3, 7, 88, 92],
    ],
    amazedChorus,
  ],
  "silent-night": [0, 1, 2].map(silentVerse),
};
