import { afterEach, describe, expect, it, vi } from "vitest";
import { exampleTrack, Instruments } from "../src/songs/instruments";

// Advance the audio clock independently of the scheduler's timer.
function setup() {
  vi.useFakeTimers();
  const sources: {
    at: number; offset: number; playbackRate: { value: number }; stop: ReturnType<typeof vi.fn>;
    loopingAtStart: boolean; node: { loop: boolean };
  }[] = [];
  const clock = {
    currentTime: 0,
    resume() {}, close() {},
    createGain: () => ({
      connect() {},
      gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
    }),
    createDynamicsCompressor: () => ({ threshold: {}, ratio: {}, connect() {} }),
    createBufferSource: () => {
      const stop = vi.fn();
      const playbackRate = { value: 1 };
      const node = {
        playbackRate, stop, loop: false,
        connect: (node: AudioNode) => node,
        start(at: number, offset: number) {
          sources.push({ at, offset, stop, playbackRate, loopingAtStart: this.loop, node: this });
        },
      };
      return node;
    },
    decodeAudioData: async () => ({}),
  };
  vi.stubGlobal("AudioContext", function () { return clock; });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })));
  return { player: new Instruments(.25), clock, sources };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("practice loops", () => {
  const track = exampleTrack({ duration: 4, notes: [
    { start: 0, duration: 1, midi: 40 },       // ends exactly at A
    { start: 0, duration: 1.5, midi: 48 },     // ringing across A
    { start: 2, duration: 2, midi: 52 },       // cut at B
    { start: 3, duration: 1, midi: 56 },       // starts exactly at B
  ] });

  it("resumes mid-loop, then repeats the entire phrase without playing past either boundary", async () => {
    const { player, clock, sources } = setup();
    await player.start(track, 2, 3, 1);
    const first = sources[0].at;
    expect(player.position).toBe(2);
    expect(sources).toHaveLength(7);
    sources.forEach(({ at, offset, stop }, i) => {
      expect(at).toBeCloseTo(first + i * .25);
      expect(offset).toBeCloseTo(i % 2 ? .25 : 0);
      if (!(i % 2)) expect(stop.mock.calls[0][0]).toBeCloseTo(at + .25);
    });
    clock.currentTime = first + .25;
    expect(player.position).toBeCloseTo(1);
    clock.currentTime += 1.125;
    expect(player.position).toBeCloseTo(1.5);
    player.stop();
    clock.currentTime += 5;
    expect(player.position).toBeCloseTo(1.5);
    expect(sources.every(s => s.stop.mock.calls.length === 2)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await player.start(track, player.position, 4);
    clock.currentTime = sources.at(-2)!.at + .5;
    expect(player.position).toBeCloseTo(4);
    player.dispose();
  });

  it("keeps a short loop on the original beat grid after a delayed refill", async () => {
    const { player, clock, sources } = setup();
    await player.start(track, 2, 2.5, 2);
    const first = sources[0].at;
    const count = sources.length;
    expect(count).toBe(13);
    clock.currentTime = first + 100.05;
    vi.advanceTimersByTime(125);
    expect(player.position).toBeCloseTo(2.2);
    expect(sources[count].at).toBeCloseTo(clock.currentTime);
    expect(sources[count].offset).toBeCloseTo(.05);
    expect(sources[count + 1].at).toBeCloseTo(first + 100.125);
    player.dispose();
  });

  it("slows a live loop without retriggering the held chord and restores tempo on the next pass", async () => {
    const { player, clock, sources } = setup();
    await player.start(track, 2, 3, 1);
    const [held, ...queued] = sources;
    const count = sources.length;
    clock.currentTime = held.at + .125;
    player.setUnit(.5);
    expect(player.position).toBeCloseTo(2.5);
    const boundary = clock.currentTime + .25;
    expect(held.stop.mock.calls.at(-1)![0]).toBeCloseTo(boundary);
    expect(queued.every(n => n.stop.mock.calls.at(-1)!.length === 0)).toBe(true);
    expect(sources[count].at).toBeCloseTo(boundary);
    expect(sources[count + 1].at).toBeCloseTo(boundary + .5);
    clock.currentTime = boundary + .125;
    expect(player.position).toBeCloseTo(1.25);
    for (const unit of [.45, .4, .35, .3, .25]) {
      const next = sources.length;
      player.setUnit(unit);
      expect(player.position).toBeCloseTo(1.25);
      expect(sources[next].at).toBeCloseTo(clock.currentTime + .75 * unit);
      expect(vi.getTimerCount()).toBe(1);
    }
    expect(fetch).toHaveBeenCalledTimes(2);
    clock.currentTime += 1.75 * .25;
    expect(player.position).toBeCloseTo(1);
    player.dispose();
  });

  it("uses the latest tempo through loading, lead-in, pause and resume without changing pitch", async () => {
    const { player, clock, sources } = setup();
    const example = exampleTrack({ duration: 8, notes: [
      { start: 0, duration: 2, midi: 49 },
      { start: 2, duration: 6, midi: 51 },
    ] });
    const ready = player.start(example, 0, 8);
    player.setUnit(.5);
    await ready;
    const [first, second] = sources;
    expect(second.at - first.at).toBeCloseTo(1);
    player.setUnit(.375);
    const [a, b] = sources.slice(2);
    expect(a.at).toBe(first.at);
    expect(b.at - a.at).toBeCloseTo(.75);
    expect(a.playbackRate.value).toBeCloseTo(2 ** (1 / 12));
    expect(b.playbackRate.value).toBeCloseTo(2 ** (-1 / 12));
    clock.currentTime = b.at + .375;
    player.setUnit(.25);
    expect(player.position).toBeCloseTo(3);
    expect(b.stop.mock.calls.at(-1)![0]).toBeCloseTo(clock.currentTime + 5 * .25 + .075);
    expect(sources).toHaveLength(4);
    player.stop();
    player.setUnit(.5);
    clock.currentTime += 10;
    expect(player.position).toBeCloseTo(3);
    await player.start(example, player.position, 8);
    expect(sources.at(-1)!.offset).toBeCloseTo(.5 * b.playbackRate.value);
    expect(fetch).toHaveBeenCalledTimes(2);
    player.dispose();
  });

  it("extends a held sample when slowing and primes its tail before a late seek", async () => {
    const { player, clock, sources } = setup();
    const held = exampleTrack({ duration: 8, notes: [{ start: 0, duration: 8, midi: 48 }] });
    await player.start(held, 0, 8);
    expect(sources[0].loopingAtStart).toBe(false);
    clock.currentTime = sources[0].at + .5;
    player.setUnit(.5);
    expect(sources).toHaveLength(1);
    expect(sources[0].node.loop).toBe(true);
    await player.start(held, 7, 8);
    expect(sources[1].offset).toBeCloseTo(3.5);
    expect(sources[1].loopingAtStart).toBe(true);
    player.dispose();
  });

  it("cancels pending loads and rejects an empty loop without scheduling repeats", async () => {
    const { player, sources } = setup();
    const pending = player.start(track, 0, 2, 0);
    player.stop();
    await pending;
    await expect(player.start(track, 1, 1, 1)).rejects.toThrow(RangeError);
    await expect(player.start(track, 1, 1 + Number.EPSILON, 1)).rejects.toThrow(RangeError);
    await expect(player.start(track, 0, 3, 1)).rejects.toThrow(RangeError);
    expect(sources).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    player.dispose();
  });
});
