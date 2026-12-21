import { describe, expect, it } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { buildFollow } from "../src/songs/follow";
import { alignLyrics } from "../src/songs/underlay";
import { seekTargets } from "../src/songs/seek";

const song = (slug: string) => songs.find(s => s.slug === slug)!;
const words = (count: number) => Array(count).fill("example").join(" ");

describe("personal lyric sheets", () => {
  for (const [slug, count] of [
    ["when-joseph-went-to-bethlehem", 111],
    ["marys-lullaby", 91],
    ["christmas-bells", 17],
    ["silver-bells", 132],
    ["believe", 197],
    ["c-h-r-i-s-t-m-a-s", 113],
    ["c-h-r-i-s-t-m-a-s", 69],
  ] as const) {
    it(slug + " fits " + count + " words without moving a guitar change", () => {
      const base = song(slug);
      const before = buildArrangement(base);
      const saved = JSON.stringify(base);
      const copy = alignLyrics(base, words(count));
      expect(JSON.stringify(base)).toBe(saved);
      const chart = buildArrangement(copy);
      expect(chart.duration).toEqual(before.duration);
      const follow = buildFollow(copy, chart);
      const sequence = (list: typeof follow.changes) => list.map(({ start, name }) => [start, name]);
      expect(sequence(follow.changes)).toEqual(sequence(buildFollow(base, before).changes));
      const targets = seekTargets(copy, follow, chart);
      const all = follow.rows.flatMap(r => [...r.words.keys()]);
      expect(all).toEqual(chart.melody);
      expect(all.every(n => !n.continuation || !n.syllable)).toBe(true);
      for (const [i, row] of follow.rows.entries()) {
        expect(row.start).toBeGreaterThan(follow.rows[i - 1]?.start ?? -1);
        const line = copy.sections[row.section].lines[row.line];
        expect(targets.lines[row.section][row.line].words).toHaveLength(
          line.replace(/\[[^\]]+\]/g, "").match(/example/g)?.length ?? 0);
      }
    });
  }

  it("carries both passes on an accented word split across chord cells", () => {
    const base = song("christmas-bells");
    const copy = alignLyrics(base, "[Verse 1]\n" + words(14) + " gardenias on balconies");
    expect(copy.sections[2].lines[0]).toContain("[D7]garden[G]ias");
    const chart = buildArrangement(copy);
    const line = seekTargets(copy, buildFollow(copy, chart), chart).lines[2][0];
    expect(line.words.at(-1)?.times).toEqual([48, 108]);
    expect(line.chords.at(-1)).toEqual([54, 114]);
  });

  it("rejects incomplete text and inconsistent shared refrains", () => {
    expect(() => alignLyrics(song("believe"), "too short")).toThrow("word counts");
    expect(() => alignLyrics(song("silver-bells"), words(111) + " different")).toThrow("repeated words");
  });
});
