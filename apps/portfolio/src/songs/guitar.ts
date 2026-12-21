import type { Bar, Tone } from "./practice";
import { shapeForBar } from "./shapes";
import type { Song } from "./types";

// Low E to high E. Both the shapes and the printed tab count from the capo.
const tuning = [40, 45, 50, 55, 59, 64];

// Fingerpicked notes on different strings can overlap. Reusing the same
// string, changing chords or damping the guitar stops the previous sound.
function strings(capo: number) {
  const notes: Tone[] = [];
  const ringing = new Map<number, Tone>();
  function stop(at: number, string: number) {
    const note = ringing.get(string);
    if (note) note.duration = Math.min(note.duration, at - note.start);
    ringing.delete(string);
  }
  function damp(at: number) {
    for (const string of ringing.keys()) stop(at, string);
  }
  function pick(string: number, fret: number, start: number, end: number, gain: number, muted = false) {
    stop(start, string);
    const note: Tone = { start, duration: end - start, midi: tuning[string] + fret + capo, gain };
    if (muted) note.muted = true;
    else ringing.set(string, note);
    notes.push(note);
  }
  return { notes, pick, damp, get sounding() { return ringing.size > 0; } };
}

// String indices within a picking cycle. Revisit the middle strings on
// the second pulse, or climb to the top string in a compound meter.
const plucks: Record<number, number[]> = {
  6: [0, 3, 4, 0, 4, 5],
  8: [0, 3, 4, 5, 0, 3, 4, 3],
  12: [0, 3, 4, 5, 4, 3, 0, 3, 4, 5, 4, 3],
};

export interface Gesture {
  kind: "bass" | "pluck" | "pinch" | "down" | "up" | "mute" | "rest" | "hold";
  strings: number[]; // Guitar numbering, 1 for high E through 6 for low E.
}

// Generate cues alongside the audio. A P can be a single pluck, a pinch,
// or part of a bass walk depending on the harmony and picking pattern.
export function guitarPlan(song: Song, bars: Bar[]) {
  const guitar = strings(song.capo);
  const gestures: Gesture[][] = [];
  const pulse = song.pulse === "♩." ? 3 : 2;
  const eighthsPerSecond = song.bpm * pulse / 60;
  const last = bars.at(-1);
  if (!last) return { notes: guitar.notes, gestures };
  const end = last.start + last.duration;
  let previous = "";
  let boundary = 0;
  for (const bar of bars) {
    const steps: Gesture[] = [];
    gestures.push(steps);
    function cue(kind: Gesture["kind"], strings: number[] = []) {
      steps.push({ kind, strings: strings.map(n => 6 - n) });
    }
    if (bar.start !== boundary || !bar.pattern.startsWith("-")) guitar.damp(boundary);
    boundary = bar.start + bar.duration;
    const chords = bar.chord.split(",");
    // Keep the descending E–D♯–D line on the fourth string above C♯.
    const walk = bar.chord === "Em,Em,Em/D#,G/D";
    for (let i = 0; i < bar.duration; i++) {
      const start = bar.start + i;
      const stroke = bar.pattern[i] ?? "-";
      const chord = chords[Math.floor(i * chords.length / bar.duration)];
      if (chord === "N.C." || stroke === ".") {
        guitar.damp(start);
        previous = "";
        cue("rest");
        continue;
      }
      if (stroke === "-") {
        cue(guitar.sounding ? "hold" : "rest");
        continue;
      }
      const change = chord !== previous;
      if (change || stroke === "X") guitar.damp(start);
      previous = chord;
      const shape = shapeForBar(chord, bar.chord);
      if (!shape) throw new Error(`Unknown guitar shape ${chord}`);
      const sounding = Array.from(shape, (fret, n) => fret === "x" ? -1 : n).filter(n => n >= 0);
      const bass = sounding[0];
      const accent = i === 0 ? 1 : i % pulse === 0 ? 0.88 : 0.74;
      if (stroke === "X") {
        cue("mute", [bass]);
        guitar.pick(bass, Number(shape[bass]), start, Math.min(boundary, start + 0.15), 0.6, true);
      } else if (stroke === "B" || walk) {
        // Alternate root and fifth under a repeated four-beat arpeggio.
        let string = bass;
        if (i === 4 && !change && bar.pattern === "BPPPBPPP" && !chord.includes("/")) {
          const root = tuning[bass] + Number(shape[bass]);
          string = sounding.find(n => n <= 2 && tuning[n] + Number(shape[n]) === root + 7) ?? bass;
        }
        cue("bass", [string]);
        guitar.pick(string, Number(shape[string]), start, end, 0.94 * accent);
      } else if (stroke === "P") {
        if (change) guitar.pick(bass, Number(shape[bass]), start, end, 0.86);
        const finger = i === 7 && bar.pattern === "BPPPBPPP" && chords.length > 1
          ? 5 : plucks[bar.pattern.length]?.[i];
        const pinch = !bar.pattern.includes("PP") || !finger;
        // A shape such as x4342x omits the top E. Keep the roll on the
        // highest sounding string instead of trying to play a muted fret.
        const selected = pinch ? sounding.slice(-3) : [sounding.includes(finger) ? finger : sounding.at(-1)!];
        cue(pinch || change ? "pinch" : "pluck", change ? [bass, ...selected] : selected);
        for (const string of selected) guitar.pick(string, Number(shape[string]), start, end, pinch ? 0.52 : 0.76);
      } else {
        const up = stroke === "U";
        const brush = !change && bar.pattern.startsWith("B");
        const order = up ? sounding.slice(-4).reverse() : brush ? sounding.slice(-3) : sounding;
        cue(up ? "up" : "down", order);
        const spread = Math.min((up ? 0.005 : 0.007) * eighthsPerSecond, (boundary - start) / order.length);
        order.forEach((string, j) => {
          guitar.pick(string, Number(shape[string]), start + j * spread, end, accent * (up ? 0.48 : 0.62));
        });
      }
    }
  }
  return { notes: guitar.notes, gestures };
}

export function guitarEvents(song: Song, bars: Bar[]): Tone[] {
  return guitarPlan(song, bars).notes;
}

export function tabTrack(song: Song, index: number): { notes: Tone[]; duration: number } {
  const guitar = strings(song.capo);
  const [beats, unit] = song.meter.split("/").map(Number);
  const eighths = beats * 8 / unit;
  const lines = song.tab[index].text.split(/\r?\n/);
  let duration = 0;
  for (let row = 0; row < lines.length; row++) {
    if (!/^e\s*\|/.test(lines[row])) continue;
    const staff = lines.slice(row, row + 6).map(line => line.split("|").slice(1, -1));
    const heading = lines[row - 1]?.trimStart().startsWith("1") ? lines[row - 2] : lines[row - 1];
    const changes = [...(heading ?? "").matchAll(/\S+/g)].map(token => token.index);
    let column = lines[row].indexOf("|") + 1;
    for (let bar = 0; bar < staff[0].length; bar++) {
      // A printed subdivision occupies two columns, with the fret left-
      // or right-aligned. A 32-column bar in 4/4 thus has 16 attacks.
      const width = staff[0][bar].length;
      const step = 2 * eighths / width;
      const splits = changes.filter(x => x >= column && x < column + width)
        .map(x => Math.floor((x - column) / 2) * step);
      for (let string = 0; string < 6; string++) {
        const part = staff[5 - string][bar];
        for (const fret of part.matchAll(/\d+|[xX]/g)) {
          const offset = Math.floor(fret.index / 2) * step;
          const until = splits.find(split => split > offset) ?? eighths;
          const muted = /x/i.test(fret[0]);
          guitar.pick(string, muted ? 0 : Number(fret[0]), duration + offset,
            duration + (muted ? Math.min(until, offset + 0.15) : until), string < 3 ? 0.9 : 0.72, muted);
        }
      }
      column += width + 1;
      duration += eighths;
    }
    row += 5;
  }
  return { notes: guitar.notes.sort((a, b) => a.start - b.start), duration };
}
