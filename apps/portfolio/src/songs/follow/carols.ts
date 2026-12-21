import type { FollowMap, LineCue } from "./types";

function mangerVerse(section: 1 | 2 | 5): LineCue[] {
  return [
    [section, 0, 0, 2, 14, 20],
    [section, 1, 24, 26, 38],
    section === 5 ? [section, 2, 48, 48, 50, 62, 68] : [section, 2, 48, 62, 68],
    // The C turnaround is printed on the last line of verse one.
    [section, 3, 72, 74, 80, 86, 90, 92, ...(section === 1 ? [98] : [])],
  ];
}

const faithfulRefrain: LineCue[] = [
  [2, 0, 0, 2],
  [2, 1, 16, 18, 26, 30],
  [2, 2, 32, 34, 38, 42, 46],
  [2, 3, 50, 50, 54, 58],
];

function unfaithfulVerse(section: 1 | 5 | 8): LineCue[] {
  return [
    [section, 0, 0, 1],
    [section, 1, 13, 13],
    [section, 2, 25, 25, 31, 37, ...(section === 8 ? [43] : [])],
  ];
}

function unfaithfulLeadIn(section: 2 | 6): LineCue[] {
  return [
    [section, 0, 0, 1, 13],
    [section, 1, 16, 25],
    [section, 2, 28, 31, 37, 43],
  ];
}

function unfaithfulChorus(section: 3 | 9, offset = 0): LineCue[] {
  return [
    [section, 0, offset, offset + 3, offset + 15],
    [section, 1, offset + 24, offset + 27, offset + 33, offset + 39],
  ];
}

const holyNightChorus: LineCue[] = [
  [1, 0, 0, 0, 12],
  [1, 1, 23, 24, 36],
  [1, 2, 47, 48, 54, 60, 66],
  [1, 3, 71, 72, 78, 84],
];

export const carols: FollowMap = {
  "away-in-a-manger": [
    [[0, 0, 0, 0, 12, 24, 36, 42]],
    mangerVerse(1),
    [], // The preceding C begins here.
    mangerVerse(2),
    [[3, 0, 0, 0, 12, 18, 24, 36]],
    [[4, 0, 0, 0, 12, 18, 24, 30, 36, 40, 42]],
    mangerVerse(5),
    [[5, 4, 0, 2, 8, 14, 18, 20]],
  ],
  "o-come-all-ye-faithful": [
    [[0, 0, 0, 0, 8, 16, 24, 28]],
    [
      [1, 0, 0, 2, 10],
      [1, 1, 18, 18, 30],
      [1, 2, 32, 34, 42, 50, 58],
      [1, 3, 66, 66, 74, 78],
      [1, 4, 82, 82, 86, 90],
    ],
    faithfulRefrain,
    [
      [3, 0, 2, 2, 10, 18, 30],
      [3, 1, 34, 34, 42, 50, 58],
      [3, 2, 66, 66, 74, 78],
      [3, 3, 81, 82, 86, 90],
    ],
    faithfulRefrain,
    [
      [4, 0, 0, 2, 10],
      [4, 1, 18, 18, 30],
      [4, 2, 34, 34, 42, 50, 58],
      [4, 3, 66, 66, 74, 78, 82, 86, 90],
    ],
    faithfulRefrain,
    [
      [5, 0, 2, 2, 10],
      [5, 1, 18, 18, 30],
      [5, 2, 34, 34, 42, 50, 58],
      [5, 3, 66, 66, 74, 78],
      [5, 4, 82, 82, 86, 90],
    ],
    faithfulRefrain,
  ],
  "o-come-all-you-unfaithful": [
    [[0, 0, 0, 0, 6, 12, 18]],
    unfaithfulVerse(1),
    unfaithfulLeadIn(2),
    unfaithfulChorus(3),
    [[4, 0, 0, 0, 6]],
    unfaithfulVerse(5),
    unfaithfulLeadIn(6),
    unfaithfulChorus(3),
    [
      [7, 0, 0, 2],
      [7, 1, 14, 14],
      [7, 2, 25, 26],
      [7, 3, 37, 38, 44],
      [7, 4, 48, 50],
      [7, 5, 62, 62],
      [7, 6, 73, 74, 77, 80, 83],
      [7, 7, 84, 86, 92],
    ],
    unfaithfulVerse(8),
    [...unfaithfulChorus(9), ...unfaithfulChorus(9, 48)],
    [[10, 0, 0, 0, 6, 12, 15, 18, 24]],
  ],
  "oh-holy-night": [
    [
      [0, 0, 0, 0],
      [0, 1, 11, 12, 18],
      [0, 2, 26, 36, 42],
      [0, 3, 54, 54, 66, 72],
      [0, 4, 80, 84, 90, 96],
      [0, 5, 107, 108, 120],
      [0, 6, 131, 132, 144],
    ],
    holyNightChorus,
    [
      [2, 0, 0, 0, 12, 18],
      [2, 1, 26, 36, 42],
      [2, 2, 54, 54, 66, 72],
      [2, 3, 80, 84, 90, 96],
      [2, 4, 107, 108, 120],
      [2, 5, 131, 132, 144],
    ],
    holyNightChorus,
    holyNightChorus,
    [[3, 0, 0, 1, 13, 22], [3, 1, 24, 25, 31, 37]],
  ],
};
