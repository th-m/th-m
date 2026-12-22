import type { Arrangement, Tone, Vocal } from "./practice";
import { nextPass, type Bounds, type LoopPlan, type Ramp } from "./ramp";
import type { Song } from "./types";

export type Mode = "Melody" | "Rhythm" | "Tabs";
type Voice = "piano" | "guitar" | "instrumental";
type Event = Tone & { voice: Voice };
export type Track = { events: Event[]; duration: number };

export function secondsPerEighth(song: Pick<Song, "meter" | "bpm">) {
  return 60 / song.bpm / (/^(6|9|12)\/8$/.test(song.meter) ? 3 : 2);
}

// Keep both printed heads of each tie for highlighting. Strike the key just once.
export function pianoNotes(notes: Vocal[]) {
  const events: Event[] = [];
  for (const note of notes) {
    const previous = events.at(-1);
    if (note.continuation && previous && previous.midi === note.midi) {
      previous.duration = note.start + note.duration - previous.start;
    } else {
      events.push({ ...note, voice: "piano" });
    }
  }
  return events;
}

export function songTrack(chart: Arrangement, guitar: Tone[]): Track {
  const events = pianoNotes(chart.melody);
  const breaks = chart.bars.filter(b => b.instrumental);
  for (const tone of guitar) {
    const backing = breaks.some(bar => tone.start >= bar.start && tone.start < bar.start + bar.duration);
    events.push({ ...tone, voice: backing ? "instrumental" : "guitar" });
  }
  return { duration: chart.duration, events: events.sort((a, b) => a.start - b.start) };
}

export function exampleTrack(tab: { notes: Tone[]; duration: number }): Track {
  return { duration: tab.duration, events: tab.notes.map(n => ({ ...n, voice: "guitar" as const })).sort((a,b) => a.start - b.start) };
}

function sampleKey(event: Event) {
  const piano = event.voice === "piano";
  const root = Math.min(piano ? 80 : 76, Math.max(40, 4 * Math.round(event.midi / 4)));
  return { root, name: (piano ? "piano-" : "guitar-") + root };
}

interface Pass extends Bounds {
  origin: number;
  from: number;
  unit: number;
  ramp?: Ramp;
}

const timeAt = (pass: Pass, beat: number) => pass.origin + (beat - pass.from) * pass.unit;
const beatAt = (pass: Pass, time: number) => pass.from + Math.max(0, time - pass.origin) / pass.unit;

// The two parts run on the same audio clock. Switching the mix requires no
// rescheduling, even when the listener changes parts during a sustained note.
export class Instruments {
  private context = new AudioContext();
  private samples = new Map<string, Promise<AudioBuffer>>();
  private buses = { piano: this.context.createGain(), guitar: this.context.createGain(), instrumental: this.context.createGain() };
  private playing = new Map<AudioBufferSourceNode, { start: number; schedule: (now: number) => void }>();
  private refill?: (after: number) => void;
  private timer?: number;
  private version = 0;
  private offset = 0;
  private looping = false;
  private plan?: LoopPlan;
  private queue: Pass[] = [];

  constructor(private unit: number) {
    const output = this.context.createDynamicsCompressor();
    output.threshold.value = -9;
    output.ratio.value = 5;
    output.connect(this.context.destination);
    for (const bus of Object.values(this.buses)) bus.connect(output);
  }

  // Passes are scheduled in hardware seconds. Reading the clock commits only
  // the boundaries already reached, even for several very short repeats.
  private current(now: number) {
    while (this.queue.length > 1 && this.queue[1].origin <= now + 1e-9) this.queue.shift();
    const pass = this.queue[0];
    if (!pass || !this.looping) return pass;
    const end = timeAt(pass, pass.end);
    if (now >= end) {
      // The tab was throttled beyond the lookahead window. Stay on the grid
      // but never award repetitions for audio that was not scheduled.
      const duration = (pass.end - pass.start) * pass.unit;
      const origin = end + Math.floor((now - end) / duration) * duration;
      this.queue[0] = { ...pass, origin, from: pass.start,
        ramp: pass.ramp && { ...pass.ramp, eligible: false } };
    }
    return this.queue[0];
  }

  // Read position and progression from the same audio quantum, particularly
  // when a pause or a video handoff lands exactly on the loop boundary.
  get snapshot() {
    const now = this.context.currentTime;
    const pass = this.current(now);
    return {
      position: pass ? beatAt(pass, now) : this.offset,
      ramp: pass?.ramp ?? this.plan?.ramp,
    };
  }

  get position() { return this.snapshot.position; }
  get ramp() { return this.snapshot.ramp; }

  setRamp(ramp: Ramp) {
    if (!this.plan) return;
    this.plan = { ...this.plan, ramp };
    this.retime(this.plan.originalUnit / (ramp.tempo / 100), ramp);
  }

  // Anchor the new tempo to the same continuous beat. Keep sounding samples
  // at their original pitch and replace only attacks queued for the future.
  setUnit(unit: number) {
    if (!(unit > 0 && Number.isFinite(unit)) || unit === this.unit) return;
    this.retime(unit);
  }

  private retime(unit: number, ramp?: Ramp) {
    const now = this.context.currentTime;
    this.unit = unit;
    const pass = this.current(now);
    if (!pass) return;
    const tempoChanged = pass.unit !== unit;
    pass.from = beatAt(pass, now);
    pass.origin = Math.max(pass.origin, now);
    pass.unit = unit;
    if (ramp) pass.ramp = ramp;
    this.queue.length = 1;
    for (const [source, note] of this.playing) {
      if (note.start > now) {
        source.stop();
        this.playing.delete(source);
      } else if (tempoChanged) note.schedule(now);
    }
    this.refill?.(now < pass.origin ? -Infinity : pass.from);
  }

  mix(mode: Mode, accompaniment: boolean, { chords = true, melody = true } = {}) {
    const at = this.context.currentTime;
    // A song mute includes instrumental passages. Tab examples play independently.
    const guitar = mode === "Tabs" || chords;
    const backing = guitar && (mode !== "Melody" || accompaniment);
    const level = mode === "Melody" ? .95 : 2.4;
    this.buses.piano.gain.setTargetAtTime(mode === "Melody" && melody ? 3.8 : 0, at, .008);
    this.buses.guitar.gain.setTargetAtTime(backing ? level : 0, at, .008);
    this.buses.instrumental.gain.setTargetAtTime(guitar ? 2.4 : 0, at, .008);
  }

  private sample(name: string) {
    let decoded = this.samples.get(name);
    if (!decoded) {
      decoded = fetch("/songbook/" + name + ".mp3")
        .then(response => {
          if (!response.ok) throw new Error("Instrument unavailable");
          return response.arrayBuffer();
        })
        .then(bytes => this.context.decodeAudioData(bytes))
        .catch(error => { this.samples.delete(name); throw error; });
      this.samples.set(name, decoded);
    }
    return decoded;
  }

  private sound(event: Event, buffer: AudioBuffer, pass: Pass) {
    const ctx = this.context;
    const time = (beat: number) => timeAt(pass, beat);
    const at = time(event.start);
    const start = Math.max(at, pass.origin, ctx.currentTime);
    const last = Math.min(pass.end, event.start + event.duration);
    if (time(last) <= start) return;
    const source = ctx.createBufferSource();
    const envelope = ctx.createGain();
    const rate = 2 ** ((event.midi - sampleKey(event).root) / 12);
    const volume = event.gain ?? 1;
    source.buffer = buffer;
    source.playbackRate.value = rate;

    let sustain = Infinity;
    const schedule = (now?: number) => {
      if (now !== undefined) {
        if (now >= sustain) return;
        envelope.gain.cancelScheduledValues(now);
      }
      const stop = time(last);
      // Repeat a whole number of cycles of the decaying tail on long holds.
      if ((stop - at) * rate > 2.6 && !source.loop) {
        const hz = 440 * 2 ** ((sampleKey(event).root - 69) / 12);
        source.loop = true;
        source.loopStart = 1.25;
        source.loopEnd = 1.25 + Math.round(hz * .45) / hz;
      }
      const tail = event.muted ? .02 : .075;
      const held = event.muted ? Math.min(stop, start + .045) : stop;
      // Fade the last note just inside the loop boundary.
      const finish = this.looping ? Math.min(time(pass.end), held + tail) : held + tail;
      sustain = Math.min(held, finish - Math.min(.008, (finish - start) / 2));
      if (now === undefined || now === start) envelope.gain.setValueAtTime(0, start);
      if (now === undefined || now <= start + .004) {
        envelope.gain.linearRampToValueAtTime(volume, Math.min(start + .004, sustain));
      }
      envelope.gain.setValueAtTime(volume, sustain);
      envelope.gain.exponentialRampToValueAtTime(.0001, finish);
      // Set up tail looping before seeking past the end of a sample.
      if (now === undefined) source.start(start, (start - at) * rate);
      source.stop(finish);
    };
    source.connect(envelope).connect(this.buses[event.voice]);
    source.onended = () => this.playing.delete(source);
    this.playing.set(source, { start, schedule });
    schedule();
  }

  async start(track: Track, from: number, end: number, loopStart?: number, plan?: LoopPlan) {
    this.stop();
    this.plan = plan;
    if (plan) this.unit = plan.originalUnit / (plan.ramp.tempo / 100);
    const first = loopStart ?? from;
    const length = loopStart === undefined ? 0 : end - first;
    // Near-identical tuplet boundaries must not turn one scheduling window
    // into thousands of repeats.
    if (loopStart !== undefined && !(first <= from && from < end && length * this.unit >= .001)) {
      throw new RangeError("Expected a playable loop containing the start position");
    }
    const version = this.version;
    this.offset = from;
    // Resume synchronously with the user gesture, before any sample fetch.
    const resumed = this.context.resume();
    // A wider repeat must be ready at its boundary without another fetch.
    const load = plan?.wider ?? { start: first, end };
    const events = track.events.filter(e => e.start < load.end && e.start + e.duration > load.start);
    const [, buffers] = await Promise.all([resumed, Promise.all(events.map(e => this.sample(sampleKey(e).name)))]);
    if (version !== this.version) return;
    this.looping = length > 0;
    this.queue = [{ from, start: first, end, origin: this.context.currentTime + .04,
      unit: this.unit, ramp: this.plan?.ramp }];
    let scanning: Pass | undefined;
    let i = 0;
    let cutoff = -Infinity;
    const fill = () => {
      const now = this.context.currentTime;
      this.current(now);
      const horizon = Math.max(now, this.queue[0].origin) + 1.5;
      let pass = this.queue.at(-1)!;
      while (true) {
        if (scanning !== pass) {
          scanning = pass;
          i = 0;
          cutoff = -Infinity;
        }
        while (i < events.length && events[i].start < pass.end) {
          const event = events[i];
          if (timeAt(pass, event.start) > horizon + 1e-9) break;
          if (event.start > cutoff && event.start + event.duration > pass.start) {
            this.sound(event, buffers[i], pass);
          }
          i++;
        }
        const origin = timeAt(pass, pass.end);
        if (!this.looping || origin > horizon + 1e-9) break;
        const ramp = pass.ramp && nextPass(pass.ramp);
        const bounds = plan && ramp ? (ramp.expanded ? plan.wider : plan.selection) : pass;
        const unit = plan && ramp ? plan.originalUnit / (ramp.tempo / 100) : pass.unit;
        pass = { start: bounds.start, end: bounds.end, from: bounds.start, origin, unit, ramp };
        this.queue.push(pass);
      }
      if (this.looping || i < events.length) this.timer = window.setTimeout(fill, 125);
    };
    this.refill = after => {
      window.clearTimeout(this.timer);
      scanning = this.queue[0];
      cutoff = after;
      i = 0;
      fill();
    };
    fill();
  }

  stop() {
    this.version++;
    const state = this.snapshot;
    this.offset = state.position;
    this.queue = [];
    this.looping = false;
    this.plan = undefined;
    this.refill = undefined;
    window.clearTimeout(this.timer);
    for (const source of this.playing.keys()) source.stop();
    this.playing.clear();
    return state;
  }

  dispose() {
    this.stop();
    void this.context.close();
  }
}
