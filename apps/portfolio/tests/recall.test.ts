import { describe, expect, it } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { buildFollow } from "../src/songs/follow";
import { cueMask, firstChord, firstWordEnd, maskScore } from "../src/songs/recall";
import { seekTargets } from "../src/songs/seek";

const catalog = songs.map(song => {
  const chart = buildArrangement(song);
  const follow = buildFollow(song, chart);
  return { song, follow, lines: seekTargets(song, follow, chart).lines };
});
const amazed = catalog.find(({ song }) => song.slug === "i-stand-all-amazed")!;

describe("memory prompts", () => {
  it("skips rests before the first sounding chord and handles instrumental or silent lines", () => {
    expect(firstChord("[N.C.] [N.C.]")).toBe(-1);
    expect(firstChord("Unto such as I")).toBe(-1);
    expect(firstChord("[G/B] [D/F#] [Em]")).toBe(0);
    expect(firstWordEnd("    ")).toBe(0);
    expect(firstWordEnd("  Oh, it is")).toBe(5);
    const { song, follow, lines } = catalog.find(item => item.song.slug === "mary-did-you-know")!;
    const row = follow.rows.find(r => song.sections[r.section].lines[r.line].startsWith("[N.C.]Mary"))!;
    const line = song.sections[row.section].lines[row.line];
    expect(firstChord(line)).toBe(1);
    const recall = cueMask(song, follow, "Recall")!;
    expect(lines[row.section][row.line].chords.map(recall.hideChord)).toEqual([true, false, true]);
  });

  it("reveals both syllables in Con[D7]fused while hiding the chord and the next word", () => {
    const { song, follow } = amazed;
    const row = follow.rows.find(r => r.section === 0 && r.line === 1)!;
    const [first, second, third] = [...row.words.keys()];
    expect([first.syllable, second.syllable, third.syllable]).toEqual(["Con", "fused", "at"]);
    const mask = cueMask(song, follow, "Memorize")!;
    expect(mask.hideLyric([first.start, second.start])).toBe(false);
    expect(mask.hideLyric([third.start])).toBe(true);
    expect(mask.hideChord([second.start])).toBe(true);
  });

  it("requires all three passes to allow a shared cue, and limits a hint to the selected line", () => {
    const { song, follow, lines } = amazed;
    const { chords, words } = lines[1][1];
    expect(chords[0]).toHaveLength(3);
    expect(words[0].times).toHaveLength(3);
    const recall = cueMask(song, follow, "Recall")!;
    expect(recall.hideChord(chords[0])).toBe(false);
    expect(recall.hideChord([chords[0][0], chords[1][1], chords[0][2]])).toBe(true);
    const memorize = cueMask(song, follow, "Memorize")!;
    expect(memorize.hideLyric(words[0].times)).toBe(false);
    expect(memorize.hideLyric([words[0].times[0], words[1].times[1], words[0].times[2]])).toBe(true);

    const secondPass = follow.rows.filter(r => r.section === 1 && r.line === 1)[1];
    const hint = cueMask(song, follow, "Perform", secondPass)!;
    expect(hint.hideChord(chords[1])).toBe(false);
    expect(hint.hideLyric(words[5].times)).toBe(false);
    expect(hint.hideChord(lines[1][2].chords[0])).toBe(true);
    expect(hint.hideLyric(lines[0][1].words[0].times)).toBe(true);
    const restored = cueMask(song, follow, "Perform")!;
    expect(restored.hideChord(chords[1])).toBe(true);
    expect(restored.hideLyric(words[5].times)).toBe(true);
  });

  for (const { song, follow, lines } of catalog) {
    it(`allows only the prompts for each stage in ${song.title}`, () => {
      expect(cueMask(song, follow, "Learn")).toBeUndefined();
      const recall = cueMask(song, follow, "Recall")!;
      const memorize = cueMask(song, follow, "Memorize")!;
      const perform = cueMask(song, follow, "Perform")!;
      for (const [section, rows] of lines.entries()) {
        for (const [line, targets] of rows.entries()) {
          const text = song.sections[section].lines[line];
          const names = text.split(/\[([^\]]+)\]/).filter((_, i) => i % 2);
          const first = names.findIndex(name => name !== "N.C.");
          expect(targets.chords.map(recall.hideChord), text).toEqual(names.map((_, i) => i !== first));
          expect(targets.words.every(word => !recall.hideLyric(word.times)), text).toBe(true);
          expect(targets.words.map(word => memorize.hideLyric(word.times)), text)
            .toEqual(targets.words.map((_, i) => i !== 0));
          expect(targets.chords.every(memorize.hideChord), text).toBe(true);
          expect(targets.chords.every(perform.hideChord), text).toBe(true);
          expect(targets.words.every(word => perform.hideLyric(word.times)), text).toBe(true);
        }
      }
    });
  }
});

it("conceals untimed score annotations and hidden accessible names without losing seek or print text", () => {
  const root = document.createElement("div");
  root.innerHTML = `<svg>
    <text class="abcjs-chord" data-seek="26" aria-label="Jump to D7 chord">D7</text>
    <text class="abcjs-annotation" aria-hidden="false">Hold D7</text>
    <text class="abcjs-lyric"><tspan data-seek="26" aria-label="Jump to fused">fused</tspan></text>
  </svg>`;
  const initial = root.innerHTML;
  const chord = root.querySelector(".abcjs-chord")!;
  const annotation = root.querySelector(".abcjs-annotation")!;
  const lyric = root.querySelector("tspan")!;
  const mask = cueMask(amazed.song, undefined, "Perform")!;
  expect(mask.hideChord([])).toBe(true);
  expect(mask.hideLyric(undefined)).toBe(true);
  const restore = maskScore(root, mask);
  expect(root.querySelectorAll("[data-masked=true]")).toHaveLength(3);
  expect(chord.getAttribute("aria-label")).toBe("Jump to chord");
  expect(lyric.getAttribute("aria-label")).toBe("Jump to syllable");
  expect(lyric.getAttribute("data-seek")).toBe("26");
  expect(lyric.textContent).toBe("fused");
  expect(annotation.getAttribute("aria-hidden")).toBe("true");
  restore();
  expect(root.innerHTML).toBe(initial);
});
