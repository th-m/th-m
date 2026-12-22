import { afterEach, describe, expect, it, vi } from "vitest";
import { exampleTrack, Instruments, pianoNotes, secondsPerEighth, songTrack } from "../src/songs/instruments";
import type { Arrangement, Vocal } from "../src/songs/practice";

describe("practice tracks", () => {
  it("uses quarter-note beats in simple meters and dotted quarters in compound meters", () => {
    for (const meter of ["3/4", "4/4"]) {
      expect(secondsPerEighth({ meter, bpm: 120 })).toBeCloseTo(0.25);
    }
    for (const meter of ["6/8", "9/8", "12/8"]) {
      expect(secondsPerEighth({ meter, bpm: 60 })).toBeCloseTo(1 / 3);
    }
  });

  it("sounds a tied chain once, leaves the printed heads intact and reattacks repeated notes", () => {
    const notes: Vocal[] = [
      { start: 1, duration: 2, midi: 60, part: 0, note: 0 },
      { start: 3, duration: 4, midi: 60, part: 0, note: 1, continuation: true },
      { start: 7, duration: 1, midi: 60, part: 0, note: 2, continuation: true },
      { start: 8, duration: 2, midi: 60, part: 0, note: 3 },
    ];
    expect(pianoNotes(notes)).toEqual([
      { ...notes[0], duration: 7, voice: "piano" },
      { ...notes[3], voice: "piano" },
    ]);
    expect(notes.map(n => n.duration)).toEqual([2, 4, 1, 2]);
  });

  it("keeps pickups and strum offsets, including the first and last boundaries of a break", () => {
    const chart: Arrangement = {
      duration: 16, sections: [],
      bars: [{ start: 4, duration: 8, chord: "D", pattern: "D-------", rhythm: 0, cell: 0, instrumental: true }],
      melody: [{ start: 11, duration: 2, midi: 62, part: 0, note: 0 }],
    };
    const notes = [12, 3.5, 4, 4.02].map(start => ({ start, duration: 0.5, midi: 50, gain: 0.6 }));
    const song = songTrack(chart, notes);
    expect(song.duration).toBe(16);
    expect(song.events.map(e => [e.start, e.voice])).toEqual([
      [3.5, "guitar"], [4, "instrumental"], [4.02, "instrumental"], [11, "piano"], [12, "guitar"],
    ]);

    const example = exampleTrack({ notes, duration: 14 });
    expect(example.duration).toBe(14);
    expect(example.events).toEqual([notes[1], notes[2], notes[3], notes[0]].map(n => ({ ...n, voice: "guitar" })));
  });
});

function mockAudio() {
  class Gain {
    level = 0;
    output?: Gain;
    connect(output: Gain) { this.output = output; }
    gain = {
      setTargetAtTime: (level: number) => { this.level = level; },
      setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
    };
  }
  class Source {
    playbackRate = { value: 1 };
    envelope?: Gain;
    connect(envelope: Gain) { this.envelope = envelope; return envelope; }
    get audible() { return (this.envelope?.output?.level ?? 0) > 0; }
    start = vi.fn<(time: number, offset: number) => void>();
    stop = vi.fn();
  }
  const sources: Source[] = [];
  const clock = {
    currentTime: 10,
    resume: vi.fn(), close: vi.fn(),
    createGain: () => new Gain(),
    createDynamicsCompressor: () => ({ threshold: {}, ratio: {}, connect: vi.fn() }),
    createBufferSource() {
      const source = new Source();
      sources.push(source);
      return source;
    },
    decodeAudioData: async () => ({}),
  };
  vi.stubGlobal("AudioContext", function () { return clock; });
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  return { clock, sources };
}

afterEach(() => { vi.unstubAllGlobals(); });

describe("practice audio clock", () => {
  it("mutes song parts independently across breaks and leaves tab examples audible", async () => {
    const { sources, clock } = mockAudio();
    const player = new Instruments(0.25);
    await player.start({ duration: 4, events: [
      { start: 0, duration: 2, midi: 60, voice: "piano" },
      { start: 0, duration: 2, midi: 48, voice: "guitar" },
      { start: 2, duration: 2, midi: 52, voice: "instrumental" },
    ] }, 0, 4);
    clock.currentTime += .25;
    const position = player.position;
    const audible = () => sources.map(source => source.audible);
    player.mix("Melody", true, { chords: false });
    expect(audible()).toEqual([true, false, false]);
    player.mix("Melody", true, { chords: false, melody: false });
    expect(audible()).toEqual([false, false, false]);
    player.mix("Melody", true, { melody: false });
    expect(audible()).toEqual([false, true, true]);
    player.mix("Rhythm", true, { chords: false });
    expect(audible()).toEqual([false, false, false]);
    player.mix("Melody", false);
    expect(audible()).toEqual([true, false, true]);
    expect(player.position).toBe(position);
    for (const source of sources) expect(source.start).toHaveBeenCalledOnce();

    player.mix("Tabs", true, { chords: false, melody: false });
    await player.start(exampleTrack({ duration: 1, notes: [
      { start: 0, duration: 1, midi: 48 },
    ] }), 0, 1);
    expect(sources.at(-1)?.audible).toBe(true);
    player.dispose();
  });

  it("changes the mix without restarting or silencing an instrumental passage", async () => {
    const { sources } = mockAudio();
    const player = new Instruments(0.25);
    player.mix("Melody", false);
    await player.start({
      duration: 8,
      events: [
        { start: 0, duration: 4, midi: 60, voice: "piano" },
        { start: 1, duration: 3, midi: 48, voice: "guitar" },
        { start: 4, duration: 4, midi: 48, voice: "instrumental" },
      ],
    }, 0, 8);
    const audible = () => sources.map(source => source.audible);
    expect(audible()).toEqual([true, false, true]);
    player.mix("Melody", true);
    expect(audible()).toEqual([true, true, true]);
    player.mix("Rhythm", false);
    expect(audible()).toEqual([false, true, true]);
    for (const source of sources) expect(source.start).toHaveBeenCalledOnce();
    player.dispose();
  });

  it("resumes inside a note, respects the selected end and freezes the playhead on stop", async () => {
    const { clock, sources } = mockAudio();
    const player = new Instruments(secondsPerEighth({ meter: "6/8", bpm: 60 }));
    const track = exampleTrack({ duration: 12, notes: [
      { start: 0, duration: 3, midi: 48 },
      { start: 3, duration: 4, midi: 48 },
      { start: 7, duration: 2, midi: 52 },
    ] });
    await player.start(track, 1, 7);
    expect(sources).toHaveLength(2);
    const [start, offset] = sources[0].start.mock.calls[0];
    expect(offset).toBeCloseTo(1 / 3);
    expect(sources[1].start.mock.calls[0][0] - start).toBeCloseTo(2 / 3);
    clock.currentTime = start + 1;
    expect(player.position).toBeCloseTo(4);
    player.stop();
    clock.currentTime += 3;
    expect(player.position).toBeCloseTo(4);
    player.dispose();
    expect(clock.close).toHaveBeenCalledOnce();
  });
});
