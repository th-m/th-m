import { BookOpen, Brain, ChevronDown, Drum, Gauge, Guitar, MicVocal, Music2, Piano, Repeat2,
  SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import type { LessonControls } from "./GuidedPractice";
import type { Practice } from "./usePractice";
import type { Song } from "./types";

export function AudioParts({ player }: { player: Practice }) {
  const song = player.source === "Melody" || player.source === "Rhythm";
  return <div className="sb-mix" role="group" aria-label="Audio parts">
    <button type="button" aria-label="Chord audio" disabled={!song}
      title={song ? (player.chordsOn ? "Mute chords" : "Unmute chords") : "Available in Melody or Rhythm"}
      aria-pressed={song && player.chordsOn} onClick={player.toggleChords}><Guitar /></button>
    <button type="button" aria-label="Melody audio" disabled={player.source !== "Melody"}
      title={player.source === "Melody" ? (player.melodyOn ? "Mute melody" : "Unmute melody") : "Available in Melody"}
      aria-pressed={player.source === "Melody" && player.melodyOn} onClick={player.toggleMelody}><Piano /></button>
  </div>;
}

export function PracticeKeys({ lesson, player, loop }: {
  lesson: LessonControls; player: Practice; loop: () => void;
}) {
  function choose(mode: "Rhythm" | "Melody") {
    if (player.source === mode) return;
    if (lesson.local) player.changeMode();
    else player.play(mode);
  }
  const actions = [
    ["Loop", Repeat2, !!player.loop, loop],
    ["Guided practice", BookOpen, !!lesson.step, lesson.guide],
    ["Sing & Strum", MicVocal, lesson.coordinate, lesson.toggleCoordination],
    ["Play from memory", Brain, lesson.memory, lesson.toggleMemory],
  ] as const;
  return <div className="sb-palette" role="group" aria-label="Practice settings">
    <div className="sb-modes" role="group" aria-label="Playback mode">
      {(["Melody", "Rhythm"] as const).map(mode => <button type="button" key={mode} aria-label={mode}
        title={mode} aria-pressed={player.source === mode} disabled={!player.ready} onClick={() => choose(mode)}>
        {mode === "Melody" ? <Music2 /> : <Drum />}
      </button>)}
    </div>
    {actions.map(([label, Icon, active, toggle]) => <button type="button" key={label} aria-label={label}
      title={label} aria-pressed={active} disabled={!player.ready} onClick={toggle}><Icon /></button>)}
  </div>;
}

export function PlayIcon({ pause }: { pause: boolean }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
    <path d={pause ? "M4 3h4v14H4zm8 0h4v14h-4z" : "M5 2.5v15l12-7.5z"} />
  </svg>;
}

export function PrintButton({ name, print, disabled }: { name: string; print: () => void; disabled?: boolean }) {
  const label = "Print " + name;
  return <button className="sb-print" aria-label={label} title={label} type="button" disabled={disabled} onClick={print}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M6 8V3h12v5M6 17H3a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-3M6 14h12v7H6zM17 11h2"/>
    </svg>
  </button>;
}

export function PlayPart({ player, mode }: { player: Practice; mode: "Melody" | "Rhythm" }) {
  const active = player.source === mode && player.playing;
  return <div className="sb-practice">
    <button className="sb-action" type="button" disabled={!player.ready} onClick={() => player.play(mode)}>
      <PlayIcon pause={active} />{active ? "Pause" : "Play"} {mode.toLowerCase()}
    </button>
    <select aria-label={mode + " section"} disabled={!player.ready} value={player.loop?.phase === "active" ? "loop" : player.section}
      onChange={e => player.chooseSection(Number(e.target.value), mode)}>
      {player.loop?.phase === "active" && <option value="loop" disabled>Practice loop</option>}
      <option value="-1">Full song</option>
      {player.sections.map((s,i) => <option key={i} value={i}>{s.name}</option>)}
    </select>
  </div>;
}

const clock = (seconds: number) => Math.floor(seconds/60) + ":" + String(Math.floor(seconds%60)).padStart(2,"0");
const precise = (seconds: number) => clock(seconds) + "." + Math.floor(seconds * 10) % 10;

function LoopGuide({ player, lesson }: { player: Practice; lesson: LessonControls }) {
  const { loop, unit, clearLoop } = player;
  if (!loop) return null;
  const { local, mask } = lesson;
  return <div className="sb-loop-guide">
    <div role="status">
      <b>A</b>
      {loop.phase === "start" ? "Pick a starting chord or lyric" : <>
        {!mask && <strong>{loop.first.label}</strong>}
        <time>{precise(loop.first.time * unit)}</time>
        <span aria-hidden="true">→</span>
        <b>B</b>
        {loop.phase === "end" ? "Pick the end to play" : <>
          {!mask && <strong>{loop.last.label}</strong>}
          <time>{precise(loop.last.until * unit)}</time>
        </>}
      </>}
    </div>
    {local && loop.phase === "active" && player.auto && !lesson.tempoOpen && player.tempo < 100 &&
      <small>{rampLabel(player)}</small>}
    {local && player.canExpand && <button type="button" className="sb-expand-loop"
      aria-pressed={player.expanded} onClick={player.toggleExpand}>
      {player.expansionPending ? "Cancel change" : player.expanded ? "Original loop" : "Expand loop"}
    </button>}
    <button type="button" onClick={clearLoop}>{loop.phase === "active" ? "Clear loop" : "Cancel"}</button>
  </div>;
}

function rampLabel(p: Practice) {
  if (p.againPending || p.advancePending) return "Next loop · " + (p.againPending ? p.previousTempo : p.nextTempo) + "%";
  if (p.hold) return "Holding " + p.tempo + "%";
  if (p.tempo === 100) return "Full speed";
  return Math.min(p.passes + 1, p.repeats) + "/" + p.repeats + " → " + p.nextTempo + "%";
}

function AutoTempo({ player: p }: { player: Practice }) {
  return <div className="sb-ramp">
    <label><input type="checkbox" checked={p.auto} onChange={p.toggleAuto} />Auto tempo</label>
    {p.auto ? <>
      <label>Every
        <select aria-label="Loops per tempo increase" value={p.repeats} onChange={e => p.setRepeats(Number(e.target.value))}>
          {Array.from({length: 8}, (_,i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        {p.repeats === 1 ? "loop" : "loops"}
      </label>
      <div className="sb-ramp-actions">
        <span aria-live="polite">{rampLabel(p)}</span>
        <button type="button" aria-pressed={p.hold} onClick={p.toggleHold}>{p.hold ? "Resume" : "Hold"}</button>
        <button type="button" disabled={p.tempo <= 50 || p.againPending} onClick={p.again}>Again</button>
        {p.tempo < 100
          ? <button type="button" disabled={p.advancePending} onClick={p.gotIt}>Got it</button>
          : <button type="button" onClick={() => p.changeTempo(60)}>Try 60%</button>}
      </div>
    </> : <span>Speed up by 5% after each set</span>}
  </div>;
}

export function Tempo({ player, bpm, lesson }: {
  player: Practice; bpm: number; lesson: LessonControls;
}) {
  const { tempoOpen: open, setTempoOpen: setOpen } = lesson;
  const button = useRef<HTMLButtonElement>(null);
  const { tempo, changeTempo } = player;
  const speed = Math.round(bpm * tempo) / 100;
  return <div className="sb-tempo" onKeyDown={event => {
    if (open && event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    }
  }}>
    <button ref={button} type="button" className="sb-tempo-toggle" aria-expanded={open} aria-label={"Tempo " + tempo + "%"}
      aria-controls="sb-tempo-settings" aria-describedby="sb-tempo-bpm" onClick={() => setOpen(!open)}>
      <Gauge size={20} />Tempo
      <span className="sb-bpm" id="sb-tempo-bpm" aria-live="polite"><b>{speed}</b> BPM</span>
      <strong>{tempo}%</strong>
      <ChevronDown size={18} />
    </button>
    <div id="sb-tempo-settings" className="sb-speed-panel" role="group" aria-label="Practice tempo" hidden={!open}>
      <div className="sb-tempo-settings">
        <button type="button" aria-label="Decrease tempo by 5 percentage points"
          disabled={tempo === 50} onClick={() => changeTempo(tempo - 5)}>−</button>
        <input type="range" aria-label="Practice tempo" min={50} max={100} step={1}
          value={tempo} aria-valuetext={tempo + "%, " + speed + " BPM"}
          style={{ backgroundSize: (tempo - 50) * 2 + "% 3px, 100% 100%" }}
          onChange={event => changeTempo(Number(event.target.value))} />
        <button type="button" aria-label="Increase tempo by 5 percentage points"
          disabled={tempo === 100} onClick={() => changeTempo(tempo + 5)}>+</button>
        <button type="button" aria-label="Reset to original tempo" title={"Original tempo · " + bpm + " BPM"}
          disabled={tempo === 100} onClick={() => changeTempo(100)}>Reset</button>
      </div>
      {lesson.local && lesson.looped && <AutoTempo player={player} />}
    </div>
  </div>;
}

export function Dock({ player, song, drawer, toggleDrawer, lesson, mobile }: {
  lesson: LessonControls;
  mobile: boolean;
  player: Practice; song: Song; drawer: boolean; toggleDrawer: () => void;
}) {
  const { source, label, playing, duration, elapsed, loading, chord, chordStart } = player;
  const liveChord = lesson.local && chord && chordStart !== undefined && (!lesson.mask || lesson.mask.chords.has(chordStart)) &&
    <span className="sb-live-chord" data-shape={chord} tabIndex={0}
      data-seek={chordStart} role="button" aria-label={"Jump to current chord " + chord}>
      {chord}
    </span>;
  const display = player.loop?.phase === "active" ? precise : clock;
  const time = display(elapsed) + " of " + display(duration);
  const ready = source === "YouTube" ? player.video.ready : player.ready;
  return <div className="sb-dock" role="region" aria-label="Playback" data-source={source}>
    {player.error && <p role="alert">{player.error}</p>}
    <LoopGuide player={player} lesson={lesson} />
    <div className="sb-transport">
      <button type="button" className="sb-transport-play" disabled={!ready}
        aria-label={playing ? "Pause playback" : "Start playback"} onClick={player.toggle}>
        <PlayIcon pause={playing} />
      </button>
      {!mobile && <div className="sb-track-info">
        {liveChord}
        <div className="sb-now" aria-live="polite">
          <div><b>{source}</b><span>{loading ? "Loading…" : label}</span></div>
          <strong>{song.title}</strong>
        </div>
      </div>}
      <div className="sb-progress">
        {mobile && <div className="sb-now">
          {liveChord}
          <span aria-live="polite">{loading ? "Loading…" : source === "YouTube" ? "YouTube" : label}</span>
        </div>}
        <time>{display(elapsed)}</time>
        <input type="range" aria-label="Playback position" aria-valuetext={time} min="0"
          max={duration || 1} step=".01" value={Math.min(duration,elapsed)} disabled={!ready || !duration}
          style={{ backgroundSize: (duration ? Math.min(100, elapsed / duration * 100) : 0) + "% 3px, 100% 100%" }}
          onChange={e => player.seek(Number(e.target.value))} />
        <time>{display(duration)}</time>
      </div>
      {mobile && <button type="button" className="sb-drawer-trigger" aria-expanded={drawer} aria-controls="sb-tools" onClick={toggleDrawer}>
        <SlidersHorizontal size={19} />Tools
      </button>}
    </div>
  </div>;
}
