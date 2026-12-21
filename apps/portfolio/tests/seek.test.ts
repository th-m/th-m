import { describe, expect, it } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { buildFollow } from "../src/songs/follow";
import { pickTime, seekTargets } from "../src/songs/seek";
import { shapes } from "../src/songs/shapes";

describe("clickable music", () => {
  for (const song of songs) {
    it(song.title + " maps every word and chord to the arrangement and a playable shape", () => {
      const chart = buildArrangement(song);
      const follow = buildFollow(song, chart);
      const targets = seekTargets(song, follow, chart);
      for (const row of follow.rows) {
        const text = song.sections[row.section].lines[row.line].replace(/\[[^\]]+\]/g, "");
        const words = targets.lines[row.section][row.line].words;
        const printed = [...text.matchAll(/\S+/g)].map(m => m[0]).filter(w => /[a-z]/i.test(w));
        expect(words.map(w => text.slice(w.from, w.to))).toEqual(printed);
        for (const word of words) {
          const first = Array.from(row.words).find(([,w]) => w.from === word.from);
          expect(word.times).toContain(first?.[0].start);
        }
      }
      for (const c of follow.changes) {
        expect(targets.lines[c.section][c.line].chords[c.index]).toContain(c.start);
        if (c.name !== "N.C.") expect(shapes[c.name]).toMatch(/^[x0-4]{6}$/);
      }
      for (const [i, part] of song.rhythm.entries()) {
        const labels = part.bars.trim().split(/\s+/).flatMap(cell => cell.split(","));
        for (const name of labels) if (name !== "N.C.") expect(shapes[name]).toMatch(/^[x0-4]{6}$/);
        const times = targets.rhythm[i].flat();
        expect(times).toHaveLength(labels.length);
        expect(times.every(list => list.length && list.every(t => t >= 0 && t < chart.duration))).toBe(true);
      }
    });
  }

  it("prefers this refrain, then the next, and exits section playback only when needed", () => {
    const song = songs.find(s => s.slug === "i-stand-all-amazed")!;
    const chart = buildArrangement(song);
    const targets = seekTargets(song, buildFollow(song, chart), chart);
    const times = targets.lines[1][1].chords[0];
    expect(times).toHaveLength(3);
    const jump = (from: number, section = -1) => pickTime(times, from, chart.sections, section);
    expect(jump(0)?.time).toBe(times[0]);
    expect(jump(times[0]+6)?.time).toBe(times[0]);
    expect(jump(chart.sections[2].start)?.time).toBe(times[1]);
    expect(jump(times[1]+5, 3)).toEqual({ time: times[1], section: 3 });
    expect(jump(times[2]-2, 5)).toEqual({ time: times[2], section: 5 });
    expect(jump(chart.sections[2].start, 2)).toEqual({ time: times[1], section: -1 });
  });
});
