import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Coordination } from "../src/songs/Coordination";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { buildFollow, type Row } from "../src/songs/follow";
import { guitarPlan } from "../src/songs/guitar";
import { loopRange, type Loop } from "../src/songs/loop";
import { shapeForBar } from "../src/songs/shapes";

const song = (slug: string) => songs.find(s => s.slug === slug)!;

describe("guitar gestures", () => {
  it("matches every performed string to its played pitch and subdivision, including capo and walking bass", () => {
    for (const s of songs) {
      const { bars } = buildArrangement(s);
      const { notes, gestures } = guitarPlan(s, bars);
      const expected = bars.flatMap((bar, index) => {
        const names = bar.chord.split(",");
        expect(gestures[index]).toHaveLength(bar.duration);
        return gestures[index].flatMap((step, i) => {
          const chord = names[Math.floor(i * names.length / bar.duration)];
          return step.strings.map(string => {
            const fret = shapeForBar(chord, bar.chord)[6 - string];
            const midi = [64, 59, 55, 50, 45, 40][string - 1] + Number(fret) + s.capo;
            return [bar.start + i, midi, step.kind === "mute"];
          });
        });
      });
      expect(notes.map(n => [Math.floor(n.start), n.midi, !!n.muted]), s.title).toEqual(expected);
    }
  });

  it("distinguishes a pinch, ringing strings, a muted hit and silence", () => {
    const { gestures } = guitarPlan(song("silent-night"), [
      { start: 0, duration: 6, chord: "G", pattern: "B-P-X.", rhythm: 0, cell: 0 },
    ]);
    expect(gestures[0].map(g => g.kind)).toEqual(["bass", "hold", "pinch", "hold", "mute", "rest"]);
    expect(gestures[0][2].strings).toEqual([3, 2, 1]);
  });
});

function guide(slug: string) {
  const s = song(slug);
  const chart = buildArrangement(s);
  const follow = buildFollow(s, chart);
  const { gestures } = guitarPlan(s, chart.bars);
  function at(position: number, lyrics: "first" | "none" | "all" = "all", hint?: Row, loop?: Loop) {
    const root = document.createElement("div");
    root.innerHTML = renderToStaticMarkup(<Coordination song={s} lyrics={lyrics} showChord={lyrics === "all"}
      player={{ chart, follow, position, gestures, loop, section: -1, source: "Melody" }} hint={hint} />);
    const active = root.querySelector<HTMLElement>("[data-syllable][aria-current=true]");
    return {
      root, active, chord: root.querySelector(".sb-coordination-head b")?.textContent,
      words: Array.from(root.querySelectorAll("[data-syllable]"), n => n.textContent),
      hand: root.querySelector("[aria-current=step]")?.getAttribute("aria-label"),
    };
  }
  return { at, follow, chart };
}

describe("voice and guitar guide", () => {
  const mary = guide("mary-did-you-know");
  it("pairs four vocal pickups, a six-eighth hold, alternating bass and the bridge strums", () => {
    expect(mary.at(0).words).toEqual(["Ma", "ry,", "did", "you"]);
    expect(mary.at(0).hand).toBe("3, Guitar rests");
    expect(mary.at(4).chord).toBe("Am");
    expect(mary.at(4).hand).toBe("1, Bass · string 5");
    expect(mary.at(8).hand).toBe("3, Bass · string 4");
    expect(mary.at(9.9).active?.textContent).toBe("know");
    expect(mary.at(9.9).active?.style.width).toBe("75%");
    expect(mary.at(12).chord).toBe("G");
    expect(mary.at(12).active?.textContent).toBe("ba");
    expect(mary.at(18).active?.textContent).toBe("boy");
    expect(mary.at(18).active?.style.width).toBe("50%");
    expect(mary.at(294).hand).toBe("2, Down strum");
    expect(mary.at(295).hand).toBe("&, Up strum");
  });

  it("keeps withheld chords and words out of the markup and limits a hint to its own row", () => {
    const first = mary.at(0, "first");
    expect(first.words).toEqual(["Ma", "ry,", "", ""]);
    expect(first.root.innerHTML).not.toContain("did");
    const hidden = mary.at(4, "none");
    expect(hidden.root.innerHTML).not.toMatch(/know|your|Am/);
    const hint = mary.at(12, "none", mary.follow.rows[0]);
    expect(hint.words).toEqual(["ba", "by", "boy", ""]);
    expect(hint.root.innerHTML).not.toContain("would");
  });

  it("follows fractional notes, short measures, instrumentals and compound meter", () => {
    const awesome = guide("awesome-god");
    expect(awesome.at(96.4).active?.textContent).toBe("when");
    expect(awesome.at(96.8).active?.textContent).toBe("the");
    const caves = guide("as-the-world-caves-in");
    const short = caves.chart.bars.find(b => b.duration === 4)!;
    expect(caves.at(short.start).root.querySelectorAll("[data-gesture]")).toHaveLength(4);
    const intro = guide("hallelujah").at(0);
    expect(intro.words).toEqual([]);
    expect(intro.root.querySelectorAll("[data-pulse=true]")).toHaveLength(4);
    expect(intro.root.querySelectorAll("[data-gesture]")).toHaveLength(12);
  });

  it("clips the guide to the loop and reuses the right lyric on each pass", () => {
    const point = { time: 4, until: 10, kind: "word" as const, label: "know" };
    const loop = mary.at(5, "all", undefined, loopRange(point, point));
    expect(loop.words).toEqual(["know"]);
    expect(loop.root.querySelectorAll("[data-outside=true]")).toHaveLength(2);
    expect(mary.at(19).active?.textContent).toBe("would");
    expect(mary.at(147).active?.textContent).toBe("will");
  });
});
