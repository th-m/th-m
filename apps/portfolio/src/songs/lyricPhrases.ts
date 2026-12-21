// A digit counts printed notes on one word, including ties and melismas.
// Each entry follows one printed chord row. Spaces allow a long line to
// break at a phrase boundary. Section numbers refer to the printed chart.
type Phrasing = {
  rows: Record<number, string[]>;
  orders: number[][];
  // Letter offset when a chord lands inside a word, keyed by section.row.chord.
  splits?: Record<string, number>;
};

const lullaby = ["33141", "31111"];
const silverChorus = ["2222", "121113", "4112", "111122"];

export const phrasing: Record<string, Phrasing> = {
  "christmas-bells": {
    rows: { 1: ["2112", "122111"], 2: ["32214", "14"] },
    orders: [[1, 2], [1, 2, 1, 2]],
    splits: { "2.0.3": 6, "2.1.1": 6 },
  },
  "marys-lullaby": {
    rows: {
      0: [...lullaby, "231123 22111", "222111 212121"],
      1: lullaby,
      2: ["2311221", "112111", "231141 22111", "213111 21111111"],
    },
    orders: [[0, 1, 2], [0, 1, 2, 1]],
    splits: { "0.0.0": 5, "0.1.0": 5, "1.0.0": 5, "1.1.0": 5 },
  },
  "when-joseph-went-to-bethlehem": {
    rows: {
      0: ["1211", "3111111", "11111111 11121", "111221 12111", "121111 11221"],
      1: ["11111", "21111111", "111113 1221", "21112 111121", "121121 1221"],
      2: ["1121", "2111122", "11122 12121"],
    },
    orders: [[0, 1, 2]],
    splits: { "0.3.1": 3, "1.2.2": 6, "1.3.0": 3, "2.0.1": 2, "2.2.3": 2 },
  },
  "silver-bells": {
    rows: {
      1: ["2222 1131", "11111213", "2222 2121", "1121212"],
      2: silverChorus,
      4: ["1111111 112111", "11211113", "11111111 11211", "1211212"],
      5: silverChorus,
    },
    orders: [[1, 2, 4], [1, 2, 4, 2], [2, 1, 2, 4, 2]],
  },
  "c-h-r-i-s-t-m-a-s": {
    rows: {
      1: ["111111 1211", "1122112", "1113113", "111111112"],
      2: ["111111 1121", "11112112", "1111111 1121", "1111122"],
      3: ["1112121"],
    },
    orders: [[1, 2], [1, 2, 2], [1, 2, 3], [1, 2, 2, 3]],
  },
  believe: {
    rows: {
      1: ["33", "1123", "113 11213", "123 1113", "11112 12112", "1121321 11121214"],
      2: ["2111212 11323", "21111 21113", "211122 11111121", "11322 2114"],
      4: ["123", "1123", "511 213", "123 1122", "2112 12112", "112121111 1133221"],
      5: ["1123", "1123", "1123", "13", "22"],
    },
    orders: [[1, 2, 4, 5], [1, 2, 4, 2, 5]],
    splits: { "2.0.0": 2, "2.2.0": 2 },
  },
};
