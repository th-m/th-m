import { useEffect, useMemo, useRef, useState } from "react";
import { exampleTrack, Instruments, secondsPerEighth, songTrack, type Mode, type Track } from "./instruments";
import type { Arrangement, Passage } from "./practice";
import { atTime, buildFollow } from "./follow";
import { pickTime, seekTargets } from "./seek";
import { expandLoop, loopPoint, loopRange, type Loop, type LoopRange, type SheetTarget } from "./loop";
import { initialRamp, manualTempo, nextTempo, type Ramp } from "./ramp";
import type { Gesture } from "./guitar";
import type { Song } from "./types";
import { useYouTube } from "./youtube";

type Source = Mode | "YouTube";
type Status = "idle" | "loading" | "playing" | "paused";
interface Music {
  chart: Arrangement;
  follow: ReturnType<typeof buildFollow>;
  targets: ReturnType<typeof seekTargets>;
  gestures: Gesture[][];
  song: Track;
  tabs: Track[];
}

async function prepare(song: Song): Promise<Music> {
  const [{ buildArrangement }, { guitarPlan, tabTrack }] = await Promise.all([import("./arrangement"), import("./guitar")]);
  const chart = buildArrangement(song);
  const follow = buildFollow(song, chart);
  const { gestures, notes } = guitarPlan(song, chart.bars);
  return {
    chart,
    follow,
    targets: seekTargets(song, follow, chart),
    gestures, song: songTrack(chart, notes),
    tabs: song.tab.map((_, index) => exampleTrack(tabTrack(song, index))),
  };
}

const inSong = (source: Source) => source === "Melody" || source === "Rhythm";

export function usePractice(song: Song, mounted: boolean, mobile = false) {
  const [music, setMusic] = useState<Music>();
  const [source, setSource] = useState<Source>("Melody");
  const [status, setStatus] = useState<Status>("idle");
  const [section, setSection] = useState(-1);
  const [ramp, setRamp] = useState(() => initialRamp());
  const [selection, setLoop] = useState<Loop>();
  const original = selection?.phase === "active" ? selection : undefined;
  const wider = useMemo(() => original && music && expandLoop(music.chart, original), [music, original]);
  const loop = ramp.expanded && wider ? wider : selection;
  const repeat = loop?.phase === "active" ? loop : undefined;
  const canExpand = !!original && !!wider && (wider.start < original.start || wider.end > original.end)
    && (ramp.tempo === 100 || ramp.expanded || ramp.expansionPending);
  const [tab, setTab] = useState(0);
  const [accompany, setAccompany] = useState(true);
  const [parts, setParts] = useState({ chords: true, melody: true });
  const songParts = mobile ? parts : undefined;
  const guitarDuringVocals = mobile || accompany;
  const [exampleTempo, setExampleTempo] = useState<number>();
  const tempo = source === "Tabs" ? exampleTempo ?? ramp.tempo : ramp.tempo;
  const [position, setPosition] = useState(0);
  const [tabPosition, setTabPosition] = useState(0);
  const cursorTime = source === "Tabs" ? tabPosition : position;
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
      const stopped = engine.stop();
      if (stopped.ramp) setRamp(stopped.ramp);
      if (source === "Tabs") {
        saved.current.set(tab, stopped.position);
        setTabPosition(stopped.position);
      } else setPosition(stopped.position);
    }
    setStatus("paused");
  }

  const video = useYouTube(mounted, () => {
    pauseLocal();
    if (!repeat) setLoop(undefined);
    setSource("YouTube");
    setError("");
  });

  // Mode, part and layout changes leave both tracks running on the same clock.
  useEffect(() => {
    if (source !== "YouTube") instrument.current?.mix(source, guitarDuringVocals, songParts);
  }, [source, guitarDuringVocals, songParts]);

  function start(mode: Mode, index: number, from: number, end: number, phrase?: LoopRange, progress = ramp) {
    if (!music) return;
    if (mounted) video.pause();
    const id = ++request.current;
    setSource(mode);
    if (mode === "Tabs") setTabPosition(from);
    else setPosition(from);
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
      engine.stop();
      const speed = mode === "Tabs" ? exampleTempo ?? progress.tempo : progress.tempo;
      engine.setUnit(originalUnit / (speed / 100));
      engine.mix(mode, guitarDuringVocals, songParts);
      const plan = phrase && {
        originalUnit, selection: phrase, wider: expandLoop(music.chart, phrase), ramp: progress,
      };
      const first = progress.expanded ? plan?.wider.start : phrase?.start;
      engine.start(mode === "Tabs" ? music.tabs[index] : music.song, from, end, first, plan)
        .then(() => { if (request.current === id) setStatus("playing"); })
        .catch(fail);
    } catch { fail(); }
  }

  // All local cursors, including highlights, read the hardware clock.
  useEffect(() => {
    if (status !== "playing") return;
    const engine = instrument.current!;
    const timer = window.setInterval(() => {
      const audible = engine.snapshot;
      if (audible.ramp) setRamp(audible.ramp);
      const setCursor = source === "Tabs" ? setTabPosition : setPosition;
      if (!audible.ramp && audible.position >= selected.end) {
        engine.stop();
        setCursor(selected.start);
        if (source === "Tabs") saved.current.delete(tab);
        setStatus("idle");
        window.clearInterval(timer);
      } else setCursor(audible.position);
    }, 40);
    return () => window.clearInterval(timer);
  }, [status, selected.start, selected.end, source, tab, repeat]);

  const active = status === "playing" || status === "loading";
  const isVideo = source === "YouTube";

  function play(mode: Mode, index = mode === "Tabs" ? tab : section) {
    if (!music) return;
    const example = mode === "Tabs";
    if (!repeat) setLoop(undefined);
    const sameTrack = example ? source === mode && tab === index : inSong(source) && index === section;
    if (sameTrack && active) {
      if (mode === source) pauseLocal();
      else setSource(mode);
      return;
    }
    if (active) pauseLocal();
    const target = example ? { start: 0, end: music.tabs[index].duration } : range;
    const last = example ? (sameTrack ? tabPosition : saved.current.get(index)) : position;
    const resume = (example || index === section) && last !== undefined && last >= target.start && last < target.end;
    if (example) setTab(index);
    else setSection(index);
    start(mode, index, resume ? last : target.start, target.end, example ? undefined : original);
  }

  function chooseSection(index: number, mode: "Rhythm" | "Melody") {
    const target = chart?.sections[index] ?? whole;
    setLoop(undefined);
    setRamp(initialRamp(ramp.tempo, ramp.repeats));
    setPosition(target.start);
    setSection(index);
    if (!inSong(source)) return;
    if (active) start(mode, index, target.start, target.end);
    else {
      setSource(mode);
      setStatus("idle");
    }
  }

  function changeMode() {
    if (!inSong(source)) return;
    setSource(source === "Melody" ? "Rhythm" : "Melody");
  }

  // Take the hardware clock's state when a control lands during a boundary.
  function updateRamp(change: (current: Ramp, atStart: boolean) => Ramp) {
    const engine = inSong(source) && active ? instrument.current : undefined;
    const audible = engine?.snapshot;
    const current = audible?.ramp ?? ramp;
    const atStart = (audible?.position ?? position) === (current.expanded ? wider?.start : original?.start);
    const next = change(current, atStart);
    setRamp(next);
    if (repeat) engine?.setRamp(next);
    else engine?.setUnit(originalUnit / (next.tempo / 100));
  }

  function toggleAuto() {
    updateRamp((s, atStart) => ({ ...s, auto: !s.auto, passes: 0, eligible: atStart, hold: false, queued: undefined }));
  }

  function setRepeats(count: number) {
    if (!Number.isFinite(count)) return;
    updateRamp(s => ({ ...s, repeats: Math.max(1, Math.min(8, Math.round(count))) }));
  }

  function toggleHold() {
    updateRamp((s, atStart) => ({ ...s, hold: !s.hold, queued: undefined, eligible: atStart }));
  }

  function toggleExpand() {
    if (canExpand) updateRamp(s => ({ ...s, expansionPending: !s.expansionPending }));
  }

  function again() {
    updateRamp(s => ({ ...s, queued: "again" }));
  }

  function gotIt() {
    updateRamp(s => ({ ...s, queued: "advance" }));
  }

  // The loop, sheet and saved positions stay in beats. Only the audio
  // clock and the player's readout convert them to practice seconds.
  function changeTempo(percent: number) {
    const next = Math.min(100, Math.max(50, percent));
    if (isVideo || next === tempo || !Number.isFinite(next)) return;
    if (source === "Tabs" && repeat) {
      instrument.current?.setUnit(originalUnit / (next / 100));
      setExampleTempo(next);
    } else {
      setExampleTempo(undefined);
      if (source === "Tabs") instrument.current?.setUnit(originalUnit / (next / 100));
      updateRamp((s, atStart) => manualTempo(s, next, atStart));
    }
  }

  function seek(seconds: number) {
    if (isVideo) return video.seek(seconds);
    const from = Math.max(selected.start, Math.min(selected.end - .001, selected.start + seconds / unit));
    const phrase = source === "Tabs" ? undefined : original;
    const progress = { ...ramp, eligible: from === selected.start };
    if (phrase) setRamp(progress);
    if (active) start(source, tab, from, selected.end, phrase, progress);
    else {
      if (source === "Tabs") {
        setTabPosition(from);
        saved.current.set(tab, from);
      } else setPosition(from);
      setStatus("paused");
    }
  }

  function beginLoop() {
    if (isVideo) video.pause();
    if (active) pauseLocal();
    if (!inSong(source)) {
      setSource("Melody");
      setStatus("paused");
    }
    setLoop({ phase: "start" });
  }

  function clearLoop() {
    setLoop(undefined);
    setRamp(initialRamp(ramp.tempo, ramp.repeats));
    if (repeat && active && inSong(source)) {
      start(source, -1, instrument.current?.position ?? position, whole.end);
    }
  }

  function jump(hit: SheetTarget) {
    if (!chart || !music) return;
    const cursor = position;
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
      const progress = initialRamp(ramp.tempo, ramp.repeats);
      setRamp(progress);
      setLoop(next);
      setSection(-1);
      const rhythm = source === "Rhythm" || (status === "idle" && first.kind === "rhythm");
      start(rhythm ? "Rhythm" : "Melody", -1, next.start, next.end, next, progress);
      return;
    }
    const keep = inside?.length ? repeat : undefined;
    const progress = keep ? { ...ramp, eligible: target.time === keep.start } : initialRamp(ramp.tempo, ramp.repeats);
    setRamp(progress);
    if (!keep) setLoop(undefined);
    const running = isVideo ? video.playing : active;
    const mode = source === "Rhythm" || (hit.kind === "rhythm" && (!inSong(source) || status === "idle")) ? "Rhythm" : "Melody";
    if (source === "Tabs" && active) pauseLocal();
    setSection(target.section);
    if (running) {
      start(mode, target.section, target.time, keep?.end ?? chart.sections[target.section]?.end ?? chart.duration,
        keep ? original : undefined, progress);
    } else {
      if (mounted) video.pause();
      setSource(mode);
      setError("");
      setPosition(target.time);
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
    elapsed: isVideo ? video.position : (cursorTime - selected.start) * unit,
    duration: isVideo ? video.duration : (selected.end - selected.start) * unit,
    label: isVideo ? song.reference.artist : source === "Tabs" || status === "idle" ? selected.name : current?.name ?? selected.name,
    play, chooseSection, changeMode, seek, jump, chart, targets: music?.targets,
    toggleGuitar: () => setAccompany(value => !value),
    chordsOn: parts.chords, melodyOn: parts.melody,
    toggleChords: () => setParts(p => ({ ...p, chords: !p.chords })),
    toggleMelody: () => setParts(p => ({ ...p, melody: !p.melody })),
    loop, beginLoop, clearLoop, unit, tempo, changeTempo,
    position, gestures: music?.gestures, follow: music?.follow,
    auto: ramp.auto, toggleAuto, repeats: ramp.repeats, setRepeats, passes: ramp.passes, wraps: ramp.wraps,
    hold: ramp.hold, toggleHold, nextTempo: nextTempo(ramp.tempo), previousTempo: ramp.previous,
    again, againPending: ramp.queued === "again", gotIt, advancePending: ramp.queued === "advance",
    expanded: ramp.expanded, expansionPending: ramp.expansionPending, canExpand, toggleExpand,
    toggle: () => isVideo ? (video.playing ? video.pause() : video.play()) : play(source),
  };
}

export type Practice = ReturnType<typeof usePractice>;
