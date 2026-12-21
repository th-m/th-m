import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";
import { ChordShapes } from "../src/songs/ChordShapes";
import { chordSpans, fingerChanges, fingerings, hand, songChords, transitionAt } from "../src/songs/fingerings";
import { Fretboard } from "../src/songs/Fretboard";
import { shapeForBar, shapes } from "../src/songs/shapes";
import type { Practice } from "../src/songs/usePractice";

const caves = songs.find(s => s.slug === "as-the-world-caves-in")!;
const chart = buildArrangement(caves);

describe("guitar fingerings", () => {
  it("reproduces every fretted string with four fingers, including explicit barres", () => {
    expect(Object.keys(fingerings).sort()).toEqual(Object.keys(shapes).sort());
    expect(Object.keys(shapes)).toHaveLength(39);
    for (const [name, frets] of Object.entries(shapes)) {
      const fingers = hand(name);
      expect(fingerings[name].fingers, name).toMatch(/^[-1234]{6}$/);
      expect(new Set(fingers.map(f => f.number)).size, name).toBe(fingers.length);
      [...frets].forEach((fret, i) => {
        const touching = fingers.filter(f => f.from <= i && f.to >= i);
        if (fret === "x" || fret === "0") {
          expect(touching, name).toHaveLength(0);
          expect(fingerings[name].fingers[i], name).toBe("-");
        } else {
          expect(Math.max(...touching.map(f => f.fret)), name).toBe(Number(fret));
          expect(touching.find(f => f.fret === Number(fret))?.number, name).toBe(Number(fingerings[name].fingers[i]));
        }
      });
    }
    expect(hand("F")).toContainEqual({ number: 1, fret: 1, from: 0, to: 5 });
    expect(hand("Bm7")).toContainEqual({ number: 1, fret: 2, from: 1, to: 5 });
    expect(hand("A")).toHaveLength(3);
    expect(hand("E7/G♯").map(f => f.from)).toEqual([0, 2, 3, 4]);
    expect(hand("N.C.")).toEqual([]);
  });

  it("keeps the index and middle fingers in place for C to Am, relative to the capo", () => {
    expect(fingerChanges(hand("C"), hand("Am"))).toEqual({ Keep: [1, 2], Move: [3], Lift: [], Add: [] });
    render(<Fretboard name="C" capo={1} />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/C chord.*capo at fret 1.*A fret 3 finger 3.*B fret 1 finger 1/);
  });

  for (const song of songs) {
    it(`covers every playable shape in ${song.title}, including instrumentals`, () => {
      const music = buildArrangement(song);
      const spans = chordSpans(music.bars, 0, music.duration);
      const names = songChords(song);
      const sounding = spans.filter(c => c.name !== "N.C.");
      expect(names.sort()).toEqual([...new Set(sounding.map(c => c.name))].sort());
      expect(sounding.every(c => !!c.frets && hand(c.name, c.frets).length)).toBe(true);
      for (const bar of music.bars) {
        const slots = bar.chord.split(",");
        const actual = Array.from({ length: bar.duration }, (_, i) =>
          transitionAt(spans, bar.start + i, false)?.current.frets);
        expect(actual, `bar at ${bar.start}`).toEqual(actual.map((_, i) =>
          shapeForBar(slots[Math.floor(i * slots.length / bar.duration)], bar.chord)));
      }
    });
  }
});

describe("timed chord transitions", () => {
  it("follows the repeated Em bass walk and the next two changes at the actual bar boundaries", () => {
    const spans = chordSpans(chart.bars, 0, chart.duration);
    expect(transitionAt(spans, 81, false)).toMatchObject({
      current: { name: "Em", frets: "xx2000", end: 85 }, next: { name: "Em/D#" },
    });
    expect(hand("Em", "xx2000")).toEqual([{ from: 2, to: 2, fret: 2, number: 3 }]);
    expect(shapes.Em).toBe("022000");
    expect(transitionAt(spans, 87, false)?.current.name).toBe("G/D");
    expect(transitionAt(spans, 96, false)).toMatchObject({
      current: { name: "C#m7b5" }, next: { name: "Cmaj7" }, progress: .5,
    });
    expect(fingerChanges(hand("C#m7b5"), hand("Cmaj7"))).toMatchObject({ Keep: [1], Move: [3] });
    expect(transitionAt(spans, 97, false)).toMatchObject({ current: { name: "Cmaj7" }, next: { name: "Cmmaj7" } });
  });

  it("clips partial bars, wraps to the first sounding chord, and respects rests and held shapes", () => {
    const spans = chordSpans(chart.bars, 86.5, 92.5);
    expect(transitionAt(spans, 92, true)).toMatchObject({
      current: { name: "C#m7b5", end: 92.5 }, next: { name: "Em/D#", start: 86.5 }, wrap: true,
    });
    expect(transitionAt(spans, 92, false)?.next).toBeUndefined();
    expect(transitionAt(chordSpans(chart.bars, 90, 91), 90.5, true)?.next).toBeUndefined();
    const pickup = chordSpans(chart.bars, 0, 16);
    expect(transitionAt(pickup, 15, true)).toMatchObject({ next: { name: "G" }, wait: true, progress: 0 });
    expect(transitionAt(pickup, 0, true)).toMatchObject({ current: { name: "N.C." }, next: { name: "G" } });
  });
});

it("keeps independent pins through playback, a mode change and recall without creating seek targets", async () => {
  const user = userEvent.setup();
  const setAnimate = vi.fn();
  const view = (position: number, masked = false, source: Practice["source"] = "Melody") =>
    <ChordShapes song={caves} animate setAnimate={setAnimate} masked={masked}
      player={{ chart, source, section: -1, position } as Practice} />;
  const { container, rerender } = render(view(96));
  const buttons = screen.getAllByRole("button");
  expect(buttons.map(button => button.textContent)).toEqual([
    "G", "C", "C6", "Am", "B7", "Em", "Em/D#", "G/D", "C#m7b5", "Cmaj7", "Cmmaj7",
  ]);
  const pins = () => within(screen.getByRole("group", { name: "Pinned fretboards" })).getAllByRole("img");
  for (const button of buttons) await user.click(button);
  expect(pins()).toHaveLength(11);
  for (const button of buttons) if (!["C6", "C#m7b5"].includes(button.textContent!)) await user.click(button);
  expect(pins()).toHaveLength(2);
  expect(container.querySelector("[data-seek], [data-shape]")).toBeNull();
  rerender(view(97, false, "Rhythm"));
  const preview = within(screen.getByRole("group", { name: "Chord changes" }));
  expect(preview.getAllByRole("img")[0]).toHaveAccessibleName(/^Cmaj7 chord/);
  expect(pins()[0]).toHaveAccessibleName(/^C6 chord/);
  expect(pins()[1]).toHaveAccessibleName(/^C#m7b5 chord/);
  rerender(view(97, true));
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  rerender(view(97, false, "YouTube"));
  expect(screen.queryByRole("group", { name: "Chord changes" })).toBeNull();
  expect(pins()).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "C6", pressed: true }));
  expect(pins()).toHaveLength(1);
  expect(pins()[0]).toHaveAccessibleName(/^C#m7b5 chord/);
  await user.click(screen.getByRole("checkbox"));
  expect(setAnimate).toHaveBeenCalledWith(false);
});
