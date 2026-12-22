import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Coordination } from "./Coordination";
import { cueMask, instructions, stages, type Stage } from "./recall";
import type { Row } from "./follow";
import type { Song } from "./types";
import type { Practice } from "./usePractice";

const lessons = ["Chord changes", "Sing & Strum", "Build speed", "Play from memory"] as const;
type Lesson = typeof lessons[number];

export function useLesson(song: Song, player: Practice, showShapes: () => void, closeDrawer: () => void, showTempo?: () => void) {
  const [step, setStep] = useState<Lesson>();
  const [animate, setAnimate] = useState(false);
  const [coordinate, setCoordinate] = useState(false);
  const [memory, setMemory] = useState(false);
  const [tempoOpen, setTempoOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("Learn");
  const [peek, setPeek] = useState<{ row: Row; pass: number }>();
  const local = player.source === "Rhythm" || player.source === "Melody";
  const looped = player.loop?.phase === "active";
  const hint = peek?.pass === player.wraps && peek.row === player.row ? peek.row : undefined;
  useEffect(() => {
    if (peek && !hint) setPeek(undefined);
  }, [peek, hint]);
  const mask = useMemo(() => cueMask(song, player.follow, stage, hint), [song, player.follow, stage, hint]);

  function chooseStage(next: Stage) {
    setPeek(undefined);
    setStage(next);
  }

  function go(next?: Lesson) {
    if (step === "Build speed" && player.auto) player.toggleAuto();
    if (next === "Build speed" && !player.auto) player.toggleAuto();
    setTempoOpen(next === "Build speed");
    setStep(next);
    setAnimate(next === "Chord changes");
    setCoordinate(next === "Sing & Strum");
    setMemory(next === "Play from memory");
    chooseStage("Learn");
    if (next === "Build speed" && showTempo) showTempo();
    else if (next !== "Chord changes" || !looped) closeDrawer();
  }

  // The second endpoint can be selected long after entering the lesson.
  const preview = useEffectEvent(showShapes);
  useEffect(() => {
    if (step === "Chord changes" && looped) preview();
  }, [step, looped]);

  // Clearing a loop, picking another section or jumping outside the selected
  // passage ends the lesson. The underlying sheet and independent tools stay usable.
  useEffect(() => {
    if (step && !player.loop) {
      setStep(undefined);
      setAnimate(false);
      setMemory(false);
      setCoordinate(false);
      setTempoOpen(false);
      setStage("Learn");
      setPeek(undefined);
    }
  }, [player.loop, step]);

  function guide() {
    if (step) {
      if (!looped) player.clearLoop();
      go();
    } else {
      if (!player.loop) player.beginLoop();
      go("Chord changes");
    }
  }

  function toggleMemory() {
    setMemory(!memory);
    chooseStage("Learn");
    closeDrawer();
  }
  function toggleCoordination() {
    setCoordinate(!coordinate);
    closeDrawer();
  }

  function toggleHint() {
    setPeek(!hint && player.row ? { row: player.row, pass: player.wraps } : undefined);
  }

  return {
    step, guide, go, local, looped, mask, coordinate, toggleCoordination,
    memory, toggleMemory, stage, chooseStage, hint, toggleHint,
    animate, setAnimate, tempoOpen, setTempoOpen, showShapes,
  };
}
export type LessonControls = ReturnType<typeof useLesson>;

export function PracticeSwitch({ label, checked, toggle, icon, disabled }: {
  label: string; checked: boolean; toggle: () => void; icon: string; disabled?: boolean;
}) {
  return <button type="button" className="sb-tool-toggle sb-feature" aria-pressed={checked} disabled={disabled} onClick={toggle}>
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={icon}/></svg>
    {label}<span aria-hidden="true" />
  </button>;
}

export function Guidance({ player, lesson, song }: { player: Practice; lesson: LessonControls; song: Song }) {
  const { step, go, local, looped, stage, mask, hint } = lesson;
  const index = step ? lessons.indexOf(step) : -1;
  const showChord = !mask || (player.chordStart !== undefined && mask.chords.has(player.chordStart));
  return <div className="sb-guidance">
    {step && <div className="sb-lesson" role="group" aria-label="Guided practice">
      <div className="sb-lesson-name" aria-live="polite">
        <span>{looped ? (index + 1) + " / 4" : "Loop"}</span>
        <strong>{looped ? step : "Choose a passage"}</strong>
      </div>
      {looped && local && <>
        {index === 0 && <button className="sb-open-shapes" type="button" onClick={lesson.showShapes}>Shapes</button>}
        {index > 0 && <button type="button" onClick={() => go(lessons[index - 1])}>Back</button>}
        {index < lessons.length - 1 && <button className="sb-next" type="button"
          onClick={() => go(lessons[index + 1])}>Next skill</button>}
      </>}
      <button type="button" onClick={lesson.guide}>{index === 3 ? "Finish" : "Exit"}</button>
    </div>}
    {!local && (looped || lesson.memory || lesson.coordinate) &&
      <div className="sb-resume">Practice paused
        <button type="button" onClick={() => player.play("Melody")}>Resume melody</button>
        <button type="button" onClick={() => player.play("Rhythm")}>Resume rhythm</button>
      </div>}
    {lesson.memory && <div className="sb-recall">
      <div className="sb-stages" role="group" aria-label="Memory cues">
        {stages.map(name => <button type="button" key={name} aria-pressed={stage === name}
          onClick={() => lesson.chooseStage(name)}>{name}</button>)}
      </div>
      <div className="sb-hints">
        <span aria-live="polite">{hint ? "Current line revealed" : instructions[stage]}</span>
        {mask && <>
          <button type="button" disabled={!player.row} aria-pressed={!!hint}
            onClick={lesson.toggleHint}>Hint</button>
          <button type="button" onClick={() => lesson.chooseStage("Learn")}>Show all</button>
        </>}
        {step !== "Play from memory" && <button type="button" onClick={lesson.toggleMemory} aria-label="Close memory practice">×</button>}
      </div>
    </div>}
    {local && lesson.coordinate && <Coordination song={song} player={player} showChord={showChord}
      lyrics={stage === "Perform" ? "none" : stage === "Memorize" ? "first" : "all"} hint={hint} />}
  </div>;
}
