import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

interface Player {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getPlayerState(): number;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

interface PlayerOptions {
  host: string;
  events: {
    onReady(event: { target: Player }): void;
    onStateChange(event: { data: number }): void;
    onAutoplayBlocked(): void;
    onError(event: { data: number }): void;
  };
}

type API = { Player: new (iframe: HTMLIFrameElement, options: PlayerOptions) => Player };
type YouTubeWindow = Window & { YT?: API; onYouTubeIframeAPIReady?: () => void };

const scriptURL = "https://www.youtube.com/iframe_api";
let loading: Promise<API> | undefined;

function loadAPI() {
  const host: YouTubeWindow = window;
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (loading) return loading;

  loading = new Promise<API>((resolve, reject) => {
    const previous = host.onYouTubeIframeAPIReady;
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${scriptURL}"]`);
    const script = existing ?? document.createElement("script");
    const timer = window.setTimeout(fail, 15000);
    function cleanup() {
      window.clearTimeout(timer);
      script.removeEventListener("error", fail);
      if (host.onYouTubeIframeAPIReady === ready) host.onYouTubeIframeAPIReady = previous;
    }
    function fail() {
      cleanup();
      if (!existing) script.remove();
      reject(new Error("YouTube API unavailable"));
    }
    function ready() {
      if (host.YT?.Player) {
        cleanup();
        resolve(host.YT);
      } else fail();
      previous?.();
    }
    host.onYouTubeIframeAPIReady = ready;
    script.addEventListener("error", fail);
    if (!existing) {
      script.async = true;
      script.src = scriptURL;
      document.head.append(script);
    }
  }).finally(() => { loading = undefined; });
  return loading;
}

const idle = { ready: false, playing: false, error: null as string | null, position: 0, duration: 0 };
const playing = 1, paused = 2, buffering = 3;
type Command = { play?: boolean; seconds?: number };

export function useYouTube(enabled: boolean, onPlay: () => void) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState(idle);
  const started = useEffectEvent(onPlay);
  const pending = useRef<Command>({});
  const flush = useRef<(() => void) | null>(null);
  const send = useCallback((command: Command) => {
    // A click can mount the iframe and request playback before the API is ready.
    Object.assign(pending.current, command);
    flush.current?.();
  }, []);
  const play = useCallback(() => send({ play: true }), [send]);
  const pause = useCallback(() => send({ play: false }), [send]);
  const seek = useCallback((seconds: number) => {
    if (Number.isFinite(seconds)) send({ seconds: Math.max(0, seconds) });
  }, [send]);

  useEffect(() => {
    const frame = ref.current;
    if (!enabled || !frame) return;
    let disposed = false;
    let player: Player | undefined;
    let poll: number | undefined;
    let starting = false;
    let cancelUntil = 0;
    let current = idle;
    const timeout = window.setTimeout(unavailable, 20000);
    function update(next: Partial<typeof idle>) {
      if (disposed) return;
      current = { ...current, ...next };
      setStatus(current);
    }
    function unavailable() {
      window.clearTimeout(timeout);
      update({ ready: false, playing: false, error: "YouTube controls couldn’t load. Try the video directly." });
    }
    function sample() {
      if (disposed || !player || !current.ready) return;
      const position = player.getCurrentTime() || 0;
      const duration = player.getDuration() || 0;
      if (position !== current.position || duration !== current.duration) update({ position, duration });
    }
    function change(state: number) {
      if (disposed || !current.ready) return;
      // A delayed play acknowledgement must not restart a track we just paused.
      if (state === playing && Date.now() < cancelUntil) {
        player?.pauseVideo();
        return;
      }
      if (state === paused) cancelUntil = 0;
      // Rebuffering during a seek must keep the compact video on screen.
      const isPlaying = state === playing || (state === buffering && current.playing);
      if (state === playing || state === paused || state === 0) starting = false;
      if (isPlaying && !current.playing) started();
      update({ playing: isPlaying, error: isPlaying ? null : current.error });
      sample();
    }

    setStatus(idle);
    loadAPI().then(({ Player }) => {
      if (disposed) return;
      player = new Player(frame, {
        host: "https://www.youtube-nocookie.com",
        events: {
          onReady({ target }) {
            if (disposed) return;
            window.clearTimeout(timeout);
            update({ ready: true, error: null });
            flush.current = () => {
              const command = pending.current;
              pending.current = {};
              const state = target.getPlayerState();
              if (command.seconds !== undefined) {
                target.seekTo(Math.min(command.seconds, target.getDuration() || Infinity), true);
              }
              if (command.play === true) {
                cancelUntil = 0;
                starting = true;
                target.playVideo();
              } else if (command.play === false) {
                if (starting || state === buffering) cancelUntil = Date.now() + 2000;
                target.pauseVideo();
              } else if (command.seconds !== undefined && !starting && state !== playing && state !== buffering && state !== paused) {
                // Seeking from a cued or ended video implicitly starts YouTube.
                target.pauseVideo();
              }
            };
            if (pending.current.play === false) sample();
            else change(target.getPlayerState());
            flush.current();
            // Native seeking also changes the clock while the video is paused.
            window.clearInterval(poll);
            poll = window.setInterval(sample, 250);
          },
          onStateChange: ({ data }) => change(data),
          onAutoplayBlocked() {
            starting = false;
            update({ playing: false, error: "Press play in the YouTube video to start." });
          },
          onError({ data }) {
            window.clearTimeout(timeout);
            update({ playing: false, error: `YouTube couldn’t play this video (error ${data}).` });
          },
        },
      });
    }).catch(unavailable);
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      window.clearInterval(poll);
      flush.current = null;
      pending.current = {};
      player?.destroy();
    };
  }, [enabled]);

  return { ref, ...(enabled ? status : idle), play, pause, seek };
}
