import type { LoopRange } from "./loop";

export type Bounds = Pick<LoopRange, "start" | "end">;

// These values describe the audible pass. The scheduler can calculate future
// passes without committing their speed or completion count to the display.
export interface Ramp {
  tempo: number;
  previous: number;
  auto: boolean;
  repeats: number;
  passes: number;
  wraps: number;
  eligible: boolean;
  hold: boolean;
  queued?: "again" | "advance";
  expanded: boolean;
  expansionPending: boolean;
}

export interface LoopPlan {
  originalUnit: number;
  selection: Bounds;
  wider: Bounds;
  ramp: Ramp;
}

export function initialRamp(tempo = 100, repeats = 3): Ramp {
  return {
    tempo, previous: Math.max(50, tempo - 5), auto: false, repeats, passes: 0, wraps: 0, eligible: true,
    hold: false, expanded: false, expansionPending: false,
  };
}

export const nextTempo = (tempo: number) => Math.min(100, tempo + 5);

export function manualTempo(ramp: Ramp, tempo: number, atStart: boolean): Ramp {
  return {
    ...ramp, tempo, previous: Math.max(50, tempo - 5), queued: undefined,
    passes: 0, eligible: atStart,
  };
}

export function nextPass(ramp: Ramp): Ramp {
  const passes = ramp.passes + (ramp.eligible && !ramp.hold ? 1 : 0);
  const advance = ramp.queued === "advance" ||
    (ramp.auto && !ramp.hold && ramp.eligible && passes >= ramp.repeats);
  const tempo = ramp.queued === "again" ? ramp.previous : advance ? nextTempo(ramp.tempo) : ramp.tempo;
  const previous = tempo === ramp.tempo ? ramp.previous
    : tempo > ramp.tempo ? ramp.tempo : Math.max(50, tempo - 5);
  return {
    ...ramp, tempo, previous, eligible: true, queued: undefined, wraps: ramp.wraps + 1,
    passes: tempo !== ramp.tempo || ramp.expansionPending || ramp.queued === "again" ? 0 : passes,
    expanded: ramp.expansionPending ? !ramp.expanded : ramp.expanded,
    expansionPending: false,
  };
}
