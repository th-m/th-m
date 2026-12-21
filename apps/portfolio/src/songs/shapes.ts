// One fret per string, low E to high E. Count from the capo and mute x.
export const shapes: Record<string, string> = {
  A: "x02220", A7: "x02020", Am: "x02210", Asus: "x02230",
  B7: "x21202", Bm: "x24432", Bm7: "x24232",
  C: "x32010", C6: "x32210", "C#7": "x4342x", "C#m7b5": "x42000", Cmaj7: "x32000", Cmmaj7: "x3100x",
  D: "xx0232", D7: "xx0212", Dm: "xx0231", Dm7: "xx0211", Dsus: "xx0233",
  "D/A": "x00232", "D/C": "x30232", "D/F#": "2x0232", "D/G": "3x0232",
  E: "022100", E7: "020130", "E7/G#": "4x2430", E7sus: "022230",
  Em: "022000", "Em/D#": "xx1000", Em7: "022030", Esus: "022200",
  F: "133211", "F#7": "242322", "F#m": "244222",
  G: "320003", G2: "3x0233", G7: "320001", Gmaj7: "3x0002", "G/B": "x20003", "G/D": "xx0003",
};

export function shapeName(name: string) {
  return name.replaceAll("♯", "#").replaceAll("♭", "b");
}

// Keep the E–D♯–D walk on the fourth string above C♯. Pinned diagrams
// continue to show the full Em, independent of the voicing in this bar.
export function shapeForBar(name: string, chord: string) {
  return name === "Em" && chord === "Em,Em,Em/D#,G/D" ? "xx2000" : shapes[shapeName(name)];
}
