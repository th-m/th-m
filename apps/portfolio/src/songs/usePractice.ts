import { useEffect, useRef, useState } from "react";
import { exampleTrack, Instruments, secondsPerEighth, songTrack, type Mode, type Track } from "./instruments";
import type { Arrangement, Passage } from "./practice";
import { atTime, buildFollow } from "./follow";
import { pickTime, seekTargets } from "./seek";
import { loopPoint, loopRange, type Loop, type SheetTarget } from "./loop";
import type { Song } from "./types";
import { useYouTube } from "./youtube";

type Source = Mode | "YouTube";
type Status = "idle" | "loading" | "playing" | "paused";
interface Music {
  chart: Arrangement;
  follow: ReturnType<typeof buildFollow>;
  targets: ReturnType<typeof seekTargets>;
  song: Track;
  tabs: Track[];
}

async function prepare(song: Song): Promise<Music> {
  const [{ buildArrangement }, { guitarEvents, tabTrack }] = await Promise.all([import("./arrangement"), import("./guitar")]);
  const chart = buildArrangement(song);
  const follow = buildFollow(song, chart);
  return {
    chart,
    follow,
    targets: seekTargets(song, follow, chart),
    song: songTrack(chart, guitarEvents(song, chart.bars)),
    tabs: song.tab.map((_, index) => exampleTrack(tabTrack(song, index))),
  };
}

const inSong = (source: Source) => source === "Melody" || source === "Rhythm";

export function usePractice(song: Song, mounted: boolean) {
  const [music, setMusic] = useState<Music>();
  const [source, setSource] = useState<Source>("Melody");
  const [status, setStatus] = useState<Status>("idle");
  const [section, setSection] = useState(-1);
  const [loop, setLoop] = useState<Loop>();
  const repeat = loop?.phase === "active" ? loop : undefined;
  const [tab, setTab] = useState(0);
  const [accompany, setAccompany] = useState(true);
  const [tempo, setTempo] = useState(100);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState("");
  const instrument = useRef<Instruments | null>(null);
  const request = useRef(0);
  const saved = useRef(new Map<number, number>());
  const originalUnit = secondsPerEighth(song);
  const unit = originalUnit / (tempo / 100);
  const chart = music?.chart;
  const whole: Passage = { name: "Full song", start: 0, end: chart?.duration ?? 0 };
  const range = repeat ? { name: "Practice loop", start: repeat.start, end: repeat.end }
    : chart?.sections[section] ?? whole;
  const selected = source === "Tabs"
    ? { start: 0, end: music?.tabs[tab].duration ?? 0, name: song.tab[tab].name }
    : range;

  useEffect(() => {
    let active = true;
    prepare(song).then(data => { if (active) setMusic(data); })
      .catch(() => { if (active) setError("Practice audio couldn’t load. Refresh to try again."); });
    return () => {
      active = false;
      request.current++;
      instrument.current?.dispose();
      instrument.current = null;
    };
  }, [song]);

  function pauseLocal() {
    request.current++;
    const engine = instrument.current;
    if (engine && (status === "playing" || status === "loading")) {
      engine.stop();
      saved.current.set(source === "Tabs" ? tab : -1, engine.position);
      setPosition(engine.position);
    }
    setStatus("paused");
  }

  const video = useYouTube(mounted, () => {
    pauseLocal();
    setLoop(undefined);
    setSource("YouTube");
    setError("");
  });

  function start(mode: Mode, index: number, from: number, end: number, loopStart?: number) {
    if (!music) return;
    if (mounted) video.pause();
    const id = ++request.current;
    setSource(mode);
    setPosition(from);
    setStatus("loading");
    setError("");
    const fail = () => {
      if (request.current !== id) return;
      instrument.current?.stop();
      setStatus("paused");
      setError("Couldn’t start practice audio. Press play to retry.");
    };
    try {
      const engine = instrument.current ??= new Instruments(unit);
      engine.mix(mode, accompany);
      engine.start(mode === "Tabs" ? music.tabs[index] : music.song, from, end, loopStart)
        .then(() => { if (request.current === id) setStatus("playing"); })
        .catch(fail);
    } catch { fail(); }
  }

  // All local cursors, including highlights, read the hardware clock.
  useEffect(() => {
    if (status !== "playing") return;
    const engine = instrument.current!;
    const timer = window.setInterval(() => {
      if (!repeat && engine.position >= selected.end) {
        engine.stop();
        setPosition(selected.start);
        saved.current.delete(source === "Tabs" ? tab : -1);
        setStatus("idle");
        window.clearInterval(timer);
      } else setPosition(engine.position);
    }, 40);
    return () => window.clearInterval(timer);
  }, [status, selected.start, selected.end, source, tab, repeat]);

  const active = status === "playing" || status === "loading";
  const isVideo = source === "YouTube";

  function play(mode: Mode, index = mode === "Tabs" ? tab : section) {
    if (!music) return;
    const example = mode === "Tabs";
    if (example || !repeat) setLoop(undefined);
    const sameTrack = example ? source === mode && tab === index : inSong(source) && index === section;
    if (sameTrack && active) {
      if (mode === source) pauseLocal();
      else {
        // Leave both tracks running. Only the mix changes, even mid-note.
        instrument.current?.mix(mode, accompany);
        setSource(mode);
      }
      return;
    }
    if (active) pauseLocal();
    const target = example ? { start: 0, end: music.tabs[index].duration } : range;
    const last = sameTrack ? position : saved.current.get(example ? index : -1);
    const resume = (example || index === section) && last !== undefined && last >= target.start && last < target.end;
    if (example) setTab(index);
    else setSection(index);
    start(mode, index, resume ? last : target.start, target.end, example ? undefined : repeat?.start);
  }

  function chooseSection(index: number, mode: "Rhythm" | "Melody") {
    const target = chart?.sections[index] ?? whole;
    setLoop(undefined);
    saved.current.delete(-1);
    setSection(index);
    if (!inSong(source)) return;
    if (active) start(mode, index, target.start, target.end);
    else {
      setSource(mode);
      setPosition(target.start);
      setStatus("idle");
    }
  }

  function changeMode() {
    if (!inSong(source)) return;
    const mode = source === "Melody" ? "Rhythm" : "Melody";
    instrument.current?.mix(mode, accompany);
    setSource(mode);
  }

  function toggleGuitar() {
    if (!isVideo) instrument.current?.mix(source, !accompany);
    setAccompany(!accompany);
  }

  // The loop, sheet and saved positions stay in beats. Only the audio
  // clock and the player's readout convert them to practice seconds.
  function changeTempo(percent: number) {
    const next = Math.min(100, Math.max(50, percent));
    if (isVideo || next === tempo || !Number.isFinite(next)) return;
    instrument.current?.setUnit(originalUnit / (next / 100));
    setTempo(next);
  }

  function seek(seconds: number) {
    if (isVideo) return video.seek(seconds);
    const from = Math.max(selected.start, Math.min(selected.end - .001, selected.start + seconds / unit));
    if (active) start(source, tab, from, selected.end, repeat?.start);
    else {
      setPosition(from);
      saved.current.set(source === "Tabs" ? tab : -1, from);
      setStatus("paused");
    }
  }

  function beginLoop() {
    if (isVideo) video.pause();
    if (active) pauseLocal();
    if (!inSong(source)) {
      setSource("Melody");
      setPosition(saved.current.get(-1) ?? range.start);
      setStatus("paused");
    }
    setLoop({ phase: "start" });
  }

  function clearLoop() {
    setLoop(undefined);
    if (repeat && active && inSong(source)) {
      start(source, -1, instrument.current?.position ?? position, whole.end);
    }
  }

  function jump(hit: SheetTarget) {
    if (!chart || !music) return;
    const cursor = inSong(source) ? position : saved.current.get(-1) ?? range.start;
    const first = loop?.phase === "end" ? loop.first : undefined;
    const inside = repeat && hit.times.filter(t => t >= repeat.start && t < repeat.end);
    const target = pickTime(inside?.length ? inside : hit.times, first?.time ?? cursor,
      chart.sections, first ? -1 : section);
    if (!target) return;
    if (loop && loop.phase !== "active") {
      const point = loopPoint(chart, music.follow, target.time, hit);
      if (!first) {
        setLoop({ phase: "end", first: point });
        return;
      }
      const next = loopRange(first, point);
      setLoop(next);
      setSection(-1);
      const rhythm = source === "Rhythm" || (status === "idle" && first.kind === "rhythm");
      start(rhythm ? "Rhythm" : "Melody", -1, next.start, next.end, next.start);
      return;
    }
    const keep = inside?.length ? repeat : undefined;
    if (!keep) setLoop(undefined);
    const running = isVideo ? video.playing : active;
    const mode = source === "Rhythm" || (hit.kind === "rhythm" && (!inSong(source) || status === "idle")) ? "Rhythm" : "Melody";
    if (source === "Tabs" && active) pauseLocal();
    setSection(target.section);
    if (running) {
      start(mode, target.section, target.time, keep?.end ?? chart.sections[target.section]?.end ?? chart.duration, keep?.start);
    } else {
      if (mounted) video.pause();
      setSource(mode);
      setError("");
      setPosition(target.time);
      saved.current.set(-1, target.time);
      setStatus("paused");
    }
  }

  const current = chart?.sections.find(s => s.start <= position && s.end > position);
  const cursor = inSong(source) && status !== "idle" && status !== "loading";
  const bar = cursor && chart ? atTime(chart.bars, position) : undefined;
  const voice = cursor && chart ? atTime(chart.melody, position) : undefined;
  const note = voice && position < voice.start + voice.duration ? voice : undefined;
  const row = cursor && music ? atTime(music.follow.rows, position) : undefined;
  const word = note && row?.words.get(note);
  const change = cursor && music ? atTime(music.follow.changes, position) : undefined;
  const shapes = bar?.chord.split(",");
  const slot = bar && shapes ? Math.floor((position - bar.start) * shapes.length / bar.duration) : 0;
  const chord = shapes?.[slot];
  const chordStart = bar && shapes && bar.start + slot * bar.duration / shapes.length;

  return {
    ready: !!music, source, section, tab, accompany, video, bar, note, error, row, word, chord,
    change: chord === "N.C." ? undefined : change, chordStart,
    sections: chart?.sections ?? [], playing: isVideo ? video.playing : active,
    loading: !isVideo && status === "loading",
    elapsed: isVideo ? video.position : (position - selected.start) * unit,
    duration: isVideo ? video.duration : (selected.end - selected.start) * unit,
    label: isVideo ? song.reference.artist : source === "Tabs" || status === "idle" ? selected.name : current?.name ?? selected.name,
    play, chooseSection, toggleGuitar, changeMode, seek, jump, chart, targets: music?.targets,
    loop, beginLoop, clearLoop, unit, tempo, changeTempo,
    toggle: () => isVideo ? (video.playing ? video.pause() : video.play()) : play(source),
  };
}

export type Practice = ReturnType<typeof usePractice>;
