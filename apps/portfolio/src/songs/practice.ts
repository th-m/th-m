// All positions and durations are in eighth notes until the audio boundary.
export interface Bar {
  start: number;
  duration: number;
  chord: string;
  pattern: string;
  rhythm: number;
  cell: number;
  instrumental?: boolean;
}

export interface Tone {
  start: number;
  duration: number;
  midi: number;
  gain?: number;
  muted?: boolean;
}

export interface Vocal extends Tone {
  part: number;
  note: number;
  /** Source staff line before abcjs wraps the music to the viewport. */
  system?: number;
  // The ABC staff may carry a different line of text for each pass.
  verse?: number;
  syllable?: string;
  chordNote?: number;
  continuation?: boolean;
}

export interface Passage {
  name: string;
  start: number;
  end: number;
  part?: number;
}

export interface Arrangement {
  bars: Bar[];
  melody: Vocal[];
  sections: Passage[];
  duration: number;
}
