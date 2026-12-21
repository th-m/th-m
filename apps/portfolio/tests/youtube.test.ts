import { act, cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useYouTube } from "../src/songs/youtube";

let video: ReturnType<typeof useYouTube>;
function Embed({ enabled = true, start = () => {} }) {
  video = useYouTube(enabled, start);
  return enabled ? createElement("iframe", { ref: video.ref }) : null;
}

function mockPlayer() {
  const player = {
    playVideo: vi.fn(), pauseVideo: vi.fn(), seekTo: vi.fn(), destroy: vi.fn(),
    getCurrentTime: vi.fn(() => 0), getDuration: vi.fn(() => 90), getPlayerState: vi.fn(() => -1),
  };
  type Events = {
    onReady(event: { target: typeof player }): void;
    onStateChange(event: { data: number }): void;
    onAutoplayBlocked(): void;
    onError(event: { data: number }): void;
  };
  let events: Events;
  const attach = vi.fn();
  class Player {
    constructor(frame: HTMLIFrameElement, options: { events: Events }) {
      attach(frame);
      events = options.events;
      return Object.assign(this, player);
    }
  }
  vi.stubGlobal("YT", { Player });
  return {
    player, attach,
    ready: () => act(() => events.onReady({ target: player })),
    state: (data: number) => act(() => {
      player.getPlayerState.mockReturnValue(data);
      events.onStateChange({ data });
    }),
    blocked: () => act(() => events.onAutoplayBlocked()),
    fail: () => act(() => events.onError({ data: 101 })),
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]').forEach(node => node.remove());
});

describe("songbook YouTube transport", () => {
  it("loads on demand and drops a pending start if the user switches tracks", async () => {
    const host = window as Window & { onYouTubeIframeAPIReady?: () => void };
    const first = render(createElement(Embed, { enabled: false }));
    expect(document.querySelector('script[src*="iframe_api"]')).toBeNull();
    first.rerender(createElement(Embed));
    first.unmount();
    const second = render(createElement(Embed));
    expect(document.querySelectorAll('script[src*="iframe_api"]')).toHaveLength(1);
    video.play();
    video.pause();
    const yt = mockPlayer();
    await act(async () => { host.onYouTubeIframeAPIReady!(); });
    expect(yt.attach).toHaveBeenCalledExactlyOnceWith(second.container.querySelector("iframe"));
    yt.ready();
    expect(yt.player.playVideo).not.toHaveBeenCalled();
    expect(yt.player.pauseVideo).toHaveBeenCalledOnce();
    expect(video.ready).toBe(true);
  });

  it("tracks native play, seek and pause, then releases the player on navigation", async () => {
    vi.useFakeTimers();
    const yt = mockPlayer();
    const start = vi.fn();
    const screen = render(createElement(Embed, { start }));
    await act(async () => {});
    yt.ready();
    expect(video.duration).toBe(90);
    yt.state(1);
    yt.state(3);
    expect(video.playing).toBe(true);
    yt.state(1);
    expect(start).toHaveBeenCalledOnce();
    expect(video.playing).toBe(true);
    yt.state(2);
    expect(video.playing).toBe(false);
    yt.player.getCurrentTime.mockReturnValue(22.5);
    act(() => { vi.advanceTimersByTime(300); });
    expect(video.position).toBe(22.5);
    video.seek(105);
    expect(yt.player.seekTo).toHaveBeenCalledWith(90, true);
    screen.unmount();
    expect(yt.player.destroy).toHaveBeenCalledOnce();
    yt.state(1);
    expect(start).toHaveBeenCalledOnce();
    yt.player.getCurrentTime.mockClear();
    act(() => { vi.advanceTimersByTime(500); });
    expect(yt.player.getCurrentTime).not.toHaveBeenCalled();
  });

  it("handles late starts and recovers from blocked playback through the iframe", async () => {
    const yt = mockPlayer();
    const start = vi.fn();
    render(createElement(Embed, { start }));
    video.seek(8);
    video.play();
    await act(async () => {});
    yt.ready();
    expect(yt.player.seekTo).toHaveBeenCalledWith(8, true);
    expect(yt.player.playVideo).toHaveBeenCalledOnce();
    yt.state(3);
    video.pause();
    yt.state(1);
    expect(start).not.toHaveBeenCalled();
    expect(yt.player.pauseVideo).toHaveBeenCalledTimes(2);
    yt.state(2);
    video.play();
    yt.blocked();
    expect(video.error).toContain("Press play");
    yt.state(1);
    expect(video.error).toBeNull();
    expect(start).toHaveBeenCalledOnce();
    yt.fail();
    expect(video.error).toContain("101");
    expect(video.playing).toBe(false);
  });

  it("shows a script error and allows another attempt after reopening", async () => {
    const screen = render(createElement(Embed));
    await act(async () => {
      document.querySelector('script[src*="iframe_api"]')!.dispatchEvent(new Event("error"));
    });
    expect(video.error).toContain("YouTube controls");
    screen.unmount();
    const yt = mockPlayer();
    render(createElement(Embed));
    await act(async () => {});
    yt.ready();
    expect(video.error).toBeNull();
    expect(video.ready).toBe(true);
  });
});
