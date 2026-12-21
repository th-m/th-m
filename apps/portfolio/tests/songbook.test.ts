import abc, { type AbcElem } from "abcjs";
import { describe, expect, it } from "vitest";
import { songs } from "../src/songs/catalog";

describe("songbook", () => {
  it("has one public route per arrangement and one recording per song", () => {
    expect(songs).toHaveLength(12);
    expect(new Set(songs.map((song) => song.slug)).size).toBe(songs.length);
    expect(new Set(songs.map((song) => song.reference.id)).size).toBe(songs.length);
  });

  for (const song of songs) {
    describe(song.title, () => {
      it("pairs chorded lyrics with a reference and six-string accompaniment", () => {
        expect(song.reference.id).toMatch(/^[\w-]{11}$/);
        expect(song.reference.note.length).toBeGreaterThan(0);
        expect(song.sections.flatMap((part) => part.lines).join("\n")).toMatch(/\[[A-G][^\]]*\][\w’]/);
        expect(song.tab.length).toBeGreaterThan(0);
        for (const part of song.tab) {
          const strings = part.text.split("\n").filter((line) => /^[eBGDAE] *\|/.test(line));
          expect(strings.map((line) => line[0]).join("")).toMatch(/^(eBGDAE)+$/);
          for (let index = 0; index < strings.length; index += 6) {
            expect(new Set(strings.slice(index, index + 6).map((line) => line.length)).size).toBe(1);
          }
        }
      });

      it("counts every eighth note in each rhythm pattern", () => {
        const [beats, unit] = song.meter.split("/").map(Number);
        expect(song.rhythm.length).toBeGreaterThan(0);
        for (const { pattern, bars } of song.rhythm) {
          expect(bars.trim()).toMatch(/[A-G]/);
          expect(pattern).toMatch(/^[DUBPX.][DUBPX.-]*$/);
          expect(pattern).toHaveLength(beats * 8 / unit);
        }
      });

      it("engraves each vocal part with lyrics, concert key and matching meter", () => {
        expect(song.scoreNote.trim()).not.toBe("");
        expect(song.score.length).toBeGreaterThan(0);
        for (const part of song.score) {
          expect(part.abc).toContain("M:" + song.meter);
          expect(part.abc).toContain("K:" + song.key.replace("♯", "#").replace("♭", "b"));
          expect(part.abc).toMatch(/^w:\s*\S/m);
          const tunes = abc.parseOnly(part.abc);
          expect(tunes).toHaveLength(1);
          expect(tunes[0].warnings ?? [], part.name).toEqual([]);

          // abcjs silently drops excess syllables when a phrase has too few notes.
          const words = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, "");
          const written = [...part.abc.matchAll(/^w:(.*)$/gm)].map(([, line]) => words(line));
          const engraved = tunes[0].lines.flatMap(({ staff }) => {
            const verses: string[] = [];
            for (const note of staff?.[0].voices?.[0] ?? []) {
              if (note.el_type !== "note") continue;
              (note as AbcElem).lyric?.forEach(({ syllable }, verse) => {
                verses[verse] = (verses[verse] ?? "") + words(syllable);
              });
            }
            return verses;
          });
          expect(engraved, part.name).toEqual(written);
        }
      });
    });
  }
});
