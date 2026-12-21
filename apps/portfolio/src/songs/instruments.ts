import type { Arrangement, Tone, Vocal } from "./practice";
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

// The two parts run on the same audio clock. Switching the mix requires no
// rescheduling, even when the listener changes parts during a sustained note.
export class Instruments {
  private context = new AudioContext();
  private samples = new Map<string, Promise<AudioBuffer>>();
  private buses = { piano: this.context.createGain(), guitar: this.context.createGain(), instrumental: this.context.createGain() };
  private playing = new Set<AudioBufferSourceNode>();
  private timer?: number;
  private version = 0;
  private origin = 0;
  private offset = 0;
  private running = false;
  private loop?: { start: number; length: number };

  constructor(private unit: number) {
    const output = this.context.createDynamicsCompressor();
    output.threshold.value = -9;
    output.ratio.value = 5;
    output.connect(this.context.destination);
    for (const bus of Object.values(this.buses)) bus.connect(output);
  }

  // The scheduler uses a continuous beat count even across repeats. Only the
  // visible cursor wraps, so a late timer never shifts the next downbeat.
  private get beat() {
    return this.offset + (this.running ? Math.max(0, this.context.currentTime - this.origin) / this.unit : 0);
  }

  get position() {
    if (!this.loop) return this.beat;
    const { start, length } = this.loop;
    const phase = (this.beat - start) % length;
    // Converting seconds to beats can land just short of the boundary.
    return start + (length - phase < 1e-9 ? 0 : phase);
  }

  mix(mode: Mode, accompaniment: boolean) {
    const at = this.context.currentTime;
    this.buses.piano.gain.setTargetAtTime(mode === "Melody" ? 3.8 : 0, at, .008);
    this.buses.guitar.gain.setTargetAtTime(mode === "Melody" ? (accompaniment ? .95 : 0) : 2.4, at, .008);
    this.buses.instrumental.gain.setTargetAtTime(2.4, at, .008);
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

  private sound(event: Event, buffer: AudioBuffer, first: number, end: number, shift: number) {
    const ctx = this.context;
    const time = (beat: number) => this.origin + (beat - this.offset + shift) * this.unit;
    const at = time(event.start);
    const start = Math.max(at, time(first), this.origin, ctx.currentTime);
    const stop = time(Math.min(end, event.start + event.duration));
    if (stop <= start) return;
    const source = ctx.createBufferSource();
    const envelope = ctx.createGain();
    const rate = 2 ** ((event.midi - sampleKey(event).root) / 12);
    const volume = event.gain ?? 1;
    source.buffer = buffer;
    source.playbackRate.value = rate;

    // Repeat a whole number of cycles of the decaying tail on long holds.
    if ((stop - at) * rate > 2.6) {
      const hz = 440 * 2 ** ((sampleKey(event).root - 69) / 12);
      source.loop = true;
      source.loopStart = 1.25;
      source.loopEnd = 1.25 + Math.round(hz * .45) / hz;
    }
    const release = event.muted ? .02 : .075;
    const held = event.muted ? Math.min(stop, start + .045) : stop;
    // Fade the last note just inside the boundary to avoid a click or a
    // release tail from the previous chord bleeding into the next pass.
    const finish = this.loop ? Math.min(time(end), held + release) : held + release;
    const sustain = Math.min(held, finish - Math.min(.008, (finish - start) / 2));
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, Math.min(start + .004, sustain));
    envelope.gain.setValueAtTime(volume, sustain);
    envelope.gain.exponentialRampToValueAtTime(.0001, finish);
    source.connect(envelope).connect(this.buses[event.voice]);
    source.onended = () => this.playing.delete(source);
    this.playing.add(source);
    source.start(start, (start - at) * rate);
    source.stop(finish);
  }

  async start(track: Track, from: number, end: number, loopStart?: number) {
    this.stop();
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
    const events = track.events.filter(e => e.start < end && e.start + e.duration > first);
    const [, buffers] = await Promise.all([resumed, Promise.all(events.map(e => this.sample(sampleKey(e).name)))]);
    if (version !== this.version) return;
    this.origin = this.context.currentTime + .04;
    this.running = true;
    if (length) this.loop = { start: first, length };
    let i = 0;
    let pass = 0;
    const fill = () => {
      const now = this.beat;
      const horizon = now + 1.5 / this.unit;
      // Skip missed passes after a background tab was throttled.
      if (length && now >= first + (pass + 1) * length) {
        pass = Math.floor((now - first) / length);
        i = 0;
      }
      while (i < events.length && Math.max(first, events[i].start) + pass * length <= horizon) {
        this.sound(events[i], buffers[i], first, end, pass * length);
        i++;
        if (i === events.length && length) {
          pass++;
          i = 0;
        }
      }
      if (i < events.length) this.timer = window.setTimeout(fill, 125);
    };
    fill();
  }

  stop() {
    this.version++;
    this.offset = this.position;
    this.loop = undefined;
    this.running = false;
    window.clearTimeout(this.timer);
    for (const source of this.playing) source.stop();
    this.playing.clear();
  }

  dispose() {
    this.stop();
    void this.context.close();
  }
}
