import abc from "abcjs";
import { describe, expect, it } from "vitest";
import { buildArrangement } from "../src/songs/arrangement";
import { songs } from "../src/songs/catalog";

const arrangements = new Map(songs.map(song => [song.slug, buildArrangement(song)]));

describe("practice arrangements", () => {
  for (const song of songs) {
    const { duration, bars, sections, melody } = arrangements.get(song.slug)!;

    it(`${song.title} covers the same clock with continuous bars and selectable passages`, () => {
      let time = 0;
      for (const bar of bars) {
        expect(bar.start).toBe(time);
        expect(bar.pattern).toHaveLength(bar.duration);
        if (bar.rhythm >= 0) {
          const changes = song.rhythm[bar.rhythm].bars.split(/\s+/);
          expect(changes[bar.cell]).toBeDefined();
        }
        time += bar.duration;
      }
      expect(time).toBe(duration);
      expect(new Set(sections.map(s => s.name)).size).toBe(sections.length);
      time = 0;
      for (const section of sections) {
        expect(section.start).toBe(time);
        expect(section.end).toBeGreaterThan(section.start);
        time = section.end;
      }
      expect(time).toBe(duration);
    });

    it(`${song.title} plays every printed note, including both ends of ties`, () => {
      const played = song.score.map(() => new Set<number>());
      let end = 0;
      for (const [index, event] of melody.entries()) {
        expect(event.start).toBeGreaterThanOrEqual(end - 1e-8);
        expect(event.duration).toBeGreaterThan(0);
        expect(event.midi).toBeGreaterThan(0);
        expect(event.midi).toBeLessThan(128);
        if (event.continuation) {
          expect(event.start).toBeCloseTo(end);
          expect(event.midi).toBe(melody[index - 1].midi);
        }
        played[event.part].add(event.note);
        end = event.start + event.duration;
      }
      expect(end).toBeLessThanOrEqual(duration);
      for (const [part, score] of song.score.entries()) {
        const [tune] = abc.parseOnly(score.abc);
        const count = tune.lines.flatMap(line => line.staff?.[0].voices?.[0] ?? [])
          .filter(note => note.el_type === "note" && !note.rest).length;
        expect([...played[part]]).toEqual(Array.from({ length: count }, (_, i) => i));
      }
    });
  }

  it("enters Away in a Manger on beat three, backs both solos and sings its tag once", () => {
    const { bars, sections, melody, duration } = arrangements.get("away-in-a-manger")!;
    expect(duration).toBe(77 * 6);
    expect(sections.map(s => s.start)).toEqual([0, 46, 144, 148, 246, 294, 340, 436]);
    expect(melody.slice(0, 3).map(n => [n.start, n.midi, n.note])).toEqual([
      [46, 60, 0], [46.25, 62, 0], [48, 62, 1],
    ]);
    expect(bars.filter(b => b.instrumental)).toHaveLength(8 + 1 + 8 + 8);
    expect(melody.some(n => n.start >= 246 && n.start < 340)).toBe(false);
    expect(bars.at(-2)?.chord).toBe("A7,A7,D");
  });

  it("fits the second verse pickup inside the 2/4 transition", () => {
    const { bars, sections } = arrangements.get("as-the-world-caves-in")!;
    const short = bars.find(b => b.duration === 4)!;
    expect(short.chord).toBe("Cmaj7");
    expect(sections[3].start).toBe(short.start + 3);
  });

  it("distinguishes a slur from a sustained tie across two whole bars", () => {
    const { melody } = arrangements.get("silent-night")!;
    expect(melody[1].continuation).toBeFalsy();
    expect(melody.filter(n => n.continuation).map(n => n.start)).toEqual([138, 282, 426]);
  });

  it("honors the written octave clef and fits the verse two triplet into one eighth", () => {
    const { melody } = arrangements.get("awesome-god")!;
    expect(melody[0].midi).toBe(52);
    const pickup = melody.filter(n => n.part === 2 && n.note < 3);
    expect(pickup.map(n => n.midi)).toEqual([50, 52, 52]);
    expect(pickup.reduce((sum, n) => sum + n.duration, 0)).toBeCloseTo(1);
  });

  it("observes accidentals, broken rhythm and the next verse pickup on beat three", () => {
    const { melody, sections } = arrangements.get("i-stand-all-amazed")!;
    expect(melody[24]).toMatchObject({ start: 45.5, duration: .5, midi: 63 });
    expect(melody[41].midi).toBe(73);
    expect(sections[2].start).toBe(144);
  });

  it("keeps Hallelujah in concert pitch and repeats only the four-bar call three times", () => {
    const { melody, duration } = arrangements.get("hallelujah")!;
    expect(duration).toBe((2 + 5 * 8 + 4 * 6 + 18) * 12);
    expect(melody[0].midi).toBe(56);
    expect(melody.filter(n => n.part === 2 && n.note === 0)).toHaveLength(1);
    expect(melody.filter(n => n.part === 2 && n.note === 2).map(n => n.start)).toEqual([792, 840, 888]);
  });

  it("takes alternate chorus endings and both written passes of the final chorus once", () => {
    const { duration, sections, melody } = arrangements.get("o-come-all-you-unfaithful")!;
    expect(duration).toBe(99 * 6);
    expect(sections.map(s => s.start)).toEqual([0, 23, 71, 117, 168, 179, 227, 273, 322, 419, 465, 564]);
    expect(melody.filter(n => n.part === 4 && n.note === 0)).toHaveLength(1);
  });

  it("backs the written interlude after verse two and keeps the next vocal pickup alone", () => {
    const { bars, melody, sections } = arrangements.get("mary-did-you-know")!;
    expect(sections.map(s => s.start)).toEqual([0, 128, 260, 291, 356, 496]);
    expect(bars.filter(b => b.instrumental)).toHaveLength(4 + 8);
    expect(bars.find(b => b.start === 356)).toMatchObject({ chord: "N.C.", duration: 4 });
    expect(melody.at(-1)).toMatchObject({ start: 488, duration: 8 });
  });

  it("changes the backing for even verses of The Sound of Silence and leaves the break open", () => {
    const { bars, duration } = arrangements.get("the-sound-of-silence")!;
    expect(duration).toBe((5 + 16 * 4 + 17) * 8);
    expect(bars.filter(b => b.cell === 5 && [2, 3].includes(b.rhythm)).map(b => b.chord))
      .toEqual(["F#m", "A", "F#m", "A"]);
    expect(bars.at(-9)?.chord).toBe("N.C.");
  });
});
