import { describe, expect, it } from "vitest";
import { songs } from "../src/songs/catalog";
import { guitarEvents, tabTrack } from "../src/songs/guitar";
import type { Bar, Tone } from "../src/songs/practice";

const song = (slug: string) => songs.find(s => s.slug === slug)!;
const pitches = (notes: Tone[]) => notes.map(n => n.midi);
const cell = (chord: string, pattern: string, start = 0, duration = pattern.length): Bar =>
  ({ start, duration, chord, pattern, rhythm: 0, cell: 0 });

function checkTrack(notes: Tone[], duration: number) {
  expect(notes.length).toBeGreaterThan(0);
  expect(notes.every((note, i) =>
    note.start >= (notes[i - 1]?.start ?? 0) && note.duration > 0 &&
    note.start + note.duration <= duration + 1e-8 &&
    Number.isInteger(note.midi) && note.midi >= 40 && note.midi <= 88 &&
    (note.gain ?? 1) > 0 && (note.gain ?? 1) <= 1
  )).toBe(true);
}

describe("rhythm guitar", () => {
  it("sounds each attack in the catalog and leaves no-chord bars silent", () => {
    for (const s of songs) {
      for (const { bars, pattern } of s.rhythm) {
        const cells = bars.split(/\s+/).map((chord, i) => cell(chord, pattern, i * pattern.length));
        const notes = guitarEvents(s, cells);
        checkTrack(notes, cells.length * pattern.length);
        const expected = cells.flatMap(bar => {
          const chords = bar.chord.split(",");
          return [...pattern].flatMap((stroke, i) => {
            const chord = chords[Math.floor(i * chords.length / pattern.length)];
            return chord === "N.C." || "-.".includes(stroke) ? [] : [bar.start + i];
          });
        });
        expect([...new Set(notes.map(n => Math.floor(n.start)))], s.title).toEqual(expected);
      }
    }
  });

  it("rolls strums in opposite directions, damps at rests and truncates a short bar", () => {
    const notes = guitarEvents(song("silent-night"), [cell("G", "D-U.XD", 6, 5)]);
    const down = notes.filter(n => n.start < 8);
    const up = notes.filter(n => n.start >= 8 && n.start < 9);
    expect(pitches(down)).toEqual([43, 47, 50, 55, 59, 67]);
    expect(pitches(up)).toEqual([67, 59, 55, 50]);
    expect(down[1].start).toBeGreaterThan(down[0].start);
    expect(up[1].start).toBeGreaterThan(up[0].start);
    expect([...down, ...up].every(n => n.start + n.duration <= 9)).toBe(true);
    expect(notes.at(-1)).toMatchObject({ start: 10, muted: true });
    expect(notes.at(-1)!.duration).toBeLessThan(1);
  });

  it("keeps the chromatic walk on the D string, then lands on C sharp", () => {
    const notes = guitarEvents(song("as-the-world-caves-in"), [
      cell("Em,Em,Em/D#,G/D", "B-P-B-P-"), cell("C#m7b5", "D-------", 8),
    ]);
    expect(pitches(notes.slice(0, 5))).toEqual([52, 52, 51, 50, 49]);
  });

  it("follows the suspended chord and alternating bass in the verse picking pattern", () => {
    const mary = song("mary-did-you-know");
    const notes = guitarEvents(mary, [cell("Am", "BPPPBPPP"), cell("Esus,E", "BPPPBPPP", 8)]);
    expect(pitches(notes)).toEqual([45, 57, 60, 64, 52, 57, 60, 57, 40, 57, 59, 64, 40, 56, 59, 64]);
    expect(notes[0].duration).toBeGreaterThan(1);
  });

  it("applies the capo once to each picked note in compound time", () => {
    const hymn = song("hallelujah");
    const notes = guitarEvents(hymn, [cell("C,Am", "BPPPPPBPPPPP")]);
    expect(pitches(notes)).toEqual([49, 56, 61, 65, 61, 56, 46, 58, 61, 65, 61, 58]);
    expect(pitches(notes)).toEqual(pitches(tabTrack(hymn, 0).notes));
  });
});

describe("guitar tablature", () => {
  it("plays every printed fret once, across all systems and meters", () => {
    for (const s of songs) {
      const [beats, unit] = s.meter.split("/").map(Number);
      for (const [index, part] of s.tab.entries()) {
        const { notes, duration } = tabTrack(s, index);
        const strings = part.text.split("\n").filter(line => /^[eBGDAE] *\|/.test(line));
        const measures = strings.filter(line => line.startsWith("e")).reduce((n, line) => n + line.split("|").length - 2, 0);
        expect(duration).toBe(measures * beats * 8 / unit);
        expect(notes).toHaveLength(strings.join("\n").match(/\d+/g)!.length);
        checkTrack(notes, duration);
      }
    }
  });

  it("aligns right-justified frets and simultaneous pinches without strum delay", () => {
    const { notes } = tabTrack(song("away-in-a-manger"), 0);
    expect(notes[0]).toMatchObject({ midi: 50, start: 0, duration: 6 });
    expect(pitches(notes.filter(n => n.start === 2))).toEqual([57, 62, 66]);
    expect(tabTrack(song("oh-holy-night"), 0).notes[0].midi).toBe(52);
  });

  it("retains sixteenth-note attacks, two-digit frets and a wrapped fourth bar", () => {
    const fast = tabTrack(song("awesome-god"), 0);
    expect(fast.duration).toBe(8);
    expect(fast.notes.some(note => note.start === 1.5)).toBe(true);
    const high = tabTrack(song("the-sound-of-silence"), 2);
    expect(high.notes.find(note => note.start === 8)?.midi).toBe(69);
    const wrapped = tabTrack(song("mary-did-you-know"), 0);
    expect(wrapped.duration).toBe(32);
    expect(pitches(wrapped.notes.filter(n => n.start >= 24))).toEqual([40, 57, 59, 64, 40, 56, 59, 64]);
  });
});
