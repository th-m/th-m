import { describe, expect, it } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { buildFollow } from "../src/songs/follow";
import { expandLoop, loopPoint, loopRange } from "../src/songs/loop";

describe("practice loop selection", () => {
  for (const song of songs) {
    it(song.title + " includes the final word, printed chord or strumming cell", () => {
      const chart = buildArrangement(song);
      const follow = buildFollow(song, chart);
      for (const row of follow.rows) {
        const notes = Array.from(row.words);
        for (const word of new Set(row.words.values())) {
          const times = notes.filter(([, w]) => w === word).map(([n]) => n);
          const last = times.at(-1)!;
          const p = loopPoint(chart, follow, times[0].start, { kind: "word", label: "" });
          expect(p.until).toBeCloseTo(last.start + last.duration);
          expect(p.until).toBeGreaterThan(p.time);
        }
      }
      for (const [i, change] of follow.changes.entries()) {
        const p = loopPoint(chart, follow, change.start, { kind: "chord", label: change.name });
        expect(p.until).toBe(follow.changes[i + 1]?.start ?? chart.duration);
        expect(p.until).toBeGreaterThan(p.time);
      }
      for (const bar of chart.bars) {
        const slots = bar.chord.split(",");
        const length = bar.duration / slots.length;
        slots.forEach((label, i) => {
          const p = loopPoint(chart, follow, bar.start + length * i, { kind: "rhythm", label });
          expect(p.until).toBeCloseTo(bar.start + length * (i + 1));
        });
      }
      for (const n of chart.melody) {
        const p = loopPoint(chart, follow, n.start, { kind: "note", label: "" });
        expect(p.until).toBeGreaterThanOrEqual(n.start + n.duration - 1e-8);
        expect(p.until).toBeLessThanOrEqual(chart.duration);
      }
    });
  }

  it("allows a single pick twice, reversed picks, and different ends at the same beat", () => {
    const song = songs.find(s => s.slug === "mary-did-you-know")!;
    const chart = buildArrangement(song);
    const follow = buildFollow(song, chart);
    const am = loopPoint(chart, follow, 4, { kind: "chord", label: "Am" });
    const know = loopPoint(chart, follow, 4, { kind: "word", label: "know" });
    const baby = loopPoint(chart, follow, 12, { kind: "word", label: "baby" });
    expect(loopRange(am, am)).toMatchObject({ start: 4, end: 12 });
    expect(loopRange(am, know)).toMatchObject({ start: 4, end: 10 });
    expect(loopRange(baby, am)).toMatchObject({ start: 4, end: 15, first: am, last: baby });
  });

  it("expands by neighboring bars and respects pickups, the final bar and original endpoints", () => {
    const chart = buildArrangement(songs.find(s => s.slug === "mary-did-you-know")!);
    const mark = { time: 4, until: 12, kind: "chord" as const, label: "Am" };
    const original = loopRange(mark, mark);
    expect(expandLoop(chart, original)).toEqual({ ...original, start: 0, end: 20 });
    expect(original).toMatchObject({ start: 4, end: 12 });
    const end = { ...original, start: chart.duration - 1, end: chart.duration };
    expect(expandLoop(chart, end).end).toBe(chart.duration);
  });
});
