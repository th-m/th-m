import { describe, expect, it } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { atTime, buildFollow } from "../src/songs/follow";

const letters = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");
const lyrics = (line: string) => line.replace(/\[[^\]]+\]/g, "");

describe("songbook playback highlighting", () => {
  for (const song of songs) {
    const chart = buildArrangement(song);
    const { rows, changes } = buildFollow(song, chart);
    const lineAt = (r: { section: number; line: number }) => song.sections[r.section].lines[r.line];

    it(song.title + " follows every printed line, chord and sung syllable in playback order", () => {
      const seen = new Set<string>();
      for (const [i, row] of rows.entries()) {
        expect(row.start).toBeGreaterThan(rows[i - 1]?.start ?? -1);
        expect(row.start).toBeLessThan(chart.duration);
        seen.add(row.section + "/" + row.line);
        const text = lyrics(lineAt(row));
        const words = [...new Set(row.words.values())].map(w => text.slice(w.from, w.to));
        expect(letters(words.join(""))).toBe(letters(text));
      }
      expect(seen.size).toBe(song.sections.reduce((total, s) => total + s.lines.length, 0));
      for (const note of chart.melody) {
        const syllable = letters(note.syllable ?? "");
        if (!syllable) continue;
        const row = atTime(rows, note.start)!;
        const word = row.words.get(note)!;
        expect(letters(lyrics(lineAt(row)).slice(word.from, word.to))).toContain(syllable);
      }

      const printed = rows.flatMap(row => Array.from(lineAt(row).matchAll(/\[([^\]]+)\]/g), m => m[1]));
      expect(changes.map(c => c.name)).toEqual(printed);
      for (const [i, change] of changes.entries()) {
        expect(change.start).toBeGreaterThan(changes[i - 1]?.start ?? -1);
        expect(change.start).toBeLessThan(chart.duration);
        const bar = atTime(chart.bars, change.start)!;
        const shapes = bar.chord.split(",");
        const index = Math.floor((change.start - bar.start) * shapes.length / bar.duration);
        expect(change.name).toBe(shapes[index]);
      }
    });
  }

  function track(slug: string) {
    const song = songs.find(s => s.slug === slug)!;
    const chart = buildArrangement(song);
    return { ...chart, ...buildFollow(song, chart) };
  }

  it("follows a vocal pickup independently from the chord and the next turnaround", () => {
    const { rows, changes } = track("away-in-a-manger");
    expect(atTime(rows, 46)).toMatchObject({ section: 1, line: 0 });
    expect(atTime(changes, 46)).toMatchObject({ section: 0, name: "G" });
    expect(atTime(changes, 48)).toMatchObject({ section: 1, name: "G" });
    expect(atTime(changes, 144)).toMatchObject({ section: 1, line: 3, name: "C" });
    expect(atTime(rows, 246)).toMatchObject({ section: 3 });
    expect(atTime(rows, 294)).toMatchObject({ section: 4 });
    expect(atTime(rows, 436)).toMatchObject({ section: 5, line: 4 });
  });

  it("returns to one printed refrain and chooses the right lyric on a shared staff", () => {
    const { rows, sections, melody } = track("o-come-all-ye-faithful");
    for (const [i, section] of sections.filter(s => s.name.startsWith("Verse")).entries()) {
      const note = melody.find(n => n.start >= section.start && n.syllable?.trim());
      expect(note?.verse).toBe(i);
    }
    for (const section of sections.filter(s => s.name.startsWith("Refrain"))) {
      expect(atTime(rows, section.start)).toMatchObject({ section: 2, line: 0 });
    }
  });

  it("tracks all three calls and the held extension of Hallelujah", () => {
    const { rows } = track("hallelujah");
    for (const beat of [789, 837, 885]) {
      expect(atTime(rows, beat)).toMatchObject({ section: 7, line: 0 });
      expect(atTime(rows, beat + 24)).toMatchObject({ section: 7, line: 1 });
    }
    expect(atTime(rows, 933)).toMatchObject({ section: 7, line: 2 });
    expect(atTime(rows, 981)).toMatchObject({ section: 7, line: 3 });
  });
});
