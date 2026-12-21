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

  constructor(private unit: number) {
    const output = this.context.createDynamicsCompressor();
    output.threshold.value = -9;
    output.ratio.value = 5;
    output.connect(this.context.destination);
    for (const bus of Object.values(this.buses)) bus.connect(output);
  }

  get position() {
    return this.offset + (this.running ? Math.max(0, this.context.currentTime - this.origin) / this.unit : 0);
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

  private sound(event: Event, buffer: AudioBuffer, end: number) {
    const ctx = this.context;
    const at = this.origin + (event.start - this.offset) * this.unit;
    const start = Math.max(at, this.origin, ctx.currentTime);
    const stop = this.origin + (Math.min(end, event.start + event.duration) - this.offset) * this.unit;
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
    const sustain = Math.min(stop, event.muted ? start + .045 : stop);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, Math.min(start + .004, sustain));
    envelope.gain.setValueAtTime(volume, sustain);
    envelope.gain.exponentialRampToValueAtTime(.0001, sustain + release);
    source.connect(envelope).connect(this.buses[event.voice]);
    source.onended = () => this.playing.delete(source);
    this.playing.add(source);
    source.start(start, (start - at) * rate);
    source.stop(sustain + release);
  }

  async start(track: Track, from: number, end: number) {
    this.stop();
    const version = this.version;
    this.offset = from;
    // Resume synchronously with the user gesture, before any sample fetch.
    const resumed = this.context.resume();
    const events = track.events.filter(e => e.start < end && e.start + e.duration > from);
    const [, buffers] = await Promise.all([resumed, Promise.all(events.map(e => this.sample(sampleKey(e).name)))]);
    if (version !== this.version) return;
    this.origin = this.context.currentTime + .04;
    this.running = true;
    let i = 0;
    const fill = () => {
      const horizon = this.position + 1.5 / this.unit;
      while (i < events.length && events[i].start <= horizon) {
        this.sound(events[i], buffers[i], end);
        i++;
      }
      if (i < events.length) this.timer = window.setTimeout(fill, 125);
    };
    fill();
  }

  stop() {
    this.version++;
    this.offset = this.position;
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
