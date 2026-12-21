import { afterEach, describe, expect, it, vi } from "vitest";
import { exampleTrack, Instruments } from "../src/songs/instruments";

// Advance the audio clock independently of the scheduler's timer.
function setup() {
  vi.useFakeTimers();
  const sources: { at: number; offset: number; stop: ReturnType<typeof vi.fn> }[] = [];
  const clock = {
    currentTime: 0,
    resume() {}, close() {},
    createGain: () => ({
      connect() {},
      gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    }),
    createDynamicsCompressor: () => ({ threshold: {}, ratio: {}, connect() {} }),
    createBufferSource: () => {
      const stop = vi.fn();
      return {
        playbackRate: {}, stop,
        connect: (node: AudioNode) => node,
        start: (at: number, offset: number) => sources.push({ at, offset, stop }),
      };
    },
    decodeAudioData: async () => ({}),
  };
  vi.stubGlobal("AudioContext", function () { return clock; });
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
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
