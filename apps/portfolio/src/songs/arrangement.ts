import abc, { type AbcElem } from "abcjs";
import type { Arrangement, Bar, Passage, Vocal } from "./practice";
import type { Song } from "./types";

// Retain the printed note order. Following the MIDI track directly would merge
// ties, add grace note attacks to the index and expand the printed repeats.
function readPart(score: Song["score"][number], part: number) {
  const [tune] = abc.parseOnly(score.abc);
  const pickup = tune.getPickupLength() * 8;
  // abcjs applies the concert key, accidentals and octave clef to midiPitches.
  tune.setUpAudio({ chordsOff: true, drumOff: true });
  const notes: Vocal[] = [];
  const lyrics: string[][] = [];
  let chordNote: number | undefined;
  let start = 0;
  let note = 0;
  let tuplet = 1;
  for (const [system, line] of tune.lines.entries()) {
    for (const item of line.staff?.[0].voices?.[0] ?? []) {
      if (item.el_type !== "note") continue;
      const element = item as AbcElem;
      if (element.startTriplet) tuplet = element.tripletMultiplier ?? 1;
      const end = start + item.duration * 8 * tuplet;
      if (element.endTriplet) tuplet = 1;
      if (!item.rest) {
        lyrics.push(element.lyric?.map(text => text.syllable) ?? []);
        if (element.chord?.some(chord => /^[A-GN]/.test(chord.name))) chordNote = note;
        const continuation = item.pitches?.[0].endTie;
        const midi = continuation ? notes.at(-1)?.midi : element.midiPitches?.[0]?.pitch;
        if (midi === undefined) throw new Error(`Missing pitch in ${score.name}, note ${note + 1}`);
        // Grace notes share their host's SVG group and borrow time from it.
        for (const grace of element.midiGraceNotePitches ?? []) {
          const duration = Math.min(.25, (end - start) / 2);
          notes.push({ start, duration, midi: grace.pitch, part, note, chordNote });
          start += duration;
        }
        notes.push({ start, duration: end - start, midi, part, system, note, chordNote, continuation });
        note++;
      }
      start = end;
    }
  }
  return { pickup, notes, lyrics, verses: Math.max(1, ...lyrics.map(row => row.length)), pass: 0 };
}

// Melody and rhythm share this clock, measured in eighth notes. A passage
// starts at its pickup, even when the backing is still on the preceding bar.
export function buildArrangement(song: Song): Arrangement {
  const parts = song.score.map(readPart);
  const melody: Vocal[] = [];
  const bars: Bar[] = [];
  const sections: Passage[] = [];
  let time = 0;

  function bar(chord: string, pattern: string, instrumental = false, rhythm = -1, cell = -1) {
    const duration = pattern.length;
    bars.push({ start: time, duration, chord, pattern, rhythm, cell, instrumental });
    time += duration;
  }

  function backing(rhythm: number, instrumental = false) {
    const { bars: changes, pattern } = song.rhythm[rhythm];
    const first = bars.length;
    changes.trim().split(/\s+/).forEach((chord, cell) => bar(chord, pattern, instrumental, rhythm, cell));
    return bars.slice(first);
  }

  function section(name: string, start = time, part?: number) {
    const previous = sections.at(-1);
    if (previous) previous.end = start;
    sections.push({ name, start, end: start, part });
  }

  function instrumental(name: string, rhythm: number) {
    section(name);
    backing(rhythm, true);
  }

  // Omit the name to continue a verse onto its next printed staff part.
  function sing(part: number, name?: string) {
    const staff = parts[part];
    const { pickup, notes, lyrics } = staff;
    const verse = staff.pass++ % staff.verses;
    if (time === 0 && pickup) bar("N.C.", ".".repeat(pickup));
    const start = time - pickup;
    if (name) section(name, start, part);
    for (const event of notes) {
      // Some verses converge onto one printed lyric (e.g. Oh Holy Night).
      const underlay = lyrics[event.note];
      const row = underlay.length === 1 ? 0 : verse;
      melody.push({ ...event, start: start + event.start, verse: row, syllable: underlay[row] });
    }
  }

  function holdLast() {
    const last = melody.at(-1)!;
    last.duration = time - last.start;
  }

  switch (song.slug) {
    case "away-in-a-manger": {
      instrumental("Intro", 0);
      sing(0, "Verse 1");
      backing(1);
      section("Turnaround");
      bar("C", "D-D-D-", true);
      sing(1, "Verse 2");
      backing(1);
      instrumental("Fiddle solo", 2);
      instrumental("Dobro solo", 3);
      sing(2, "Verse 3");
      backing(1)[7].chord = "G,G,D";
      // The tag is already sung on the last staff of verse three.
      section("Last line again", time - 2, 2);
      backing(4);
      holdLast();
      break;
    }
    case "as-the-world-caves-in": {
      for (let verse = 1; verse <= 2; verse++) {
        sing(verse === 1 ? 0 : 3, `Verse ${verse}`);
        backing(0);
        sing(1, `Pre-chorus ${verse}`);
        backing(1);
        sing(2, verse === 1 ? "Chorus" : "Final chorus");
        const last = backing(2).at(-1)!;
        if (verse === 1) {
          // The final Cmaj7 changes to 2/4. Verse two takes its last eighth.
          time -= 4;
          last.duration = 4;
          last.pattern = last.pattern.slice(0, 4);
        } else {
          holdLast();
        }
      }
      break;
    }
    case "awesome-god":
      for (let verse = 1; verse <= 2; verse++) {
        sing(verse === 1 ? 0 : 2, `Verse ${verse}`);
        backing(0);
        backing(1);
        sing(1, verse === 1 ? "Chorus" : "Final chorus");
        backing(2);
      }
      holdLast();
      break;
    case "be-thou-my-vision":
      for (let verse = 1; verse <= 5; verse++) {
        sing(0, `Verse ${verse}`);
        backing(0);
        backing(1);
      }
      sing(1, "Ending");
      backing(2);
      break;
    case "hallelujah": {
      instrumental("Intro", 0);
      for (let verse = 1; verse <= 5; verse++) {
        sing(0, `Verse ${verse}`);
        backing(1);
        if (verse < 5) {
          sing(1, `Chorus ${verse}`);
          for (const change of backing(2).slice(-2)) {
            change.pattern = song.rhythm[0].pattern;
            change.instrumental = true;
          }
        }
      }
      // The chart requests three passes of the four-bar call. Its pickup
      // and six-bar extension occur once. The rhythm already spells it out.
      const outro = parts[2];
      const call = 4 * 12;
      const repeat = outro.notes.filter(n => n.start >= outro.pickup && n.start < outro.pickup + call);
      const tail = outro.notes.filter(n => n.start >= outro.pickup + call);
      outro.notes = [
        ...outro.notes.filter(n => n.start < outro.pickup),
        ...[0, 1, 2].flatMap(i => repeat.map(n => ({ ...n, start: n.start + i * call }))),
        ...tail.map(n => ({ ...n, start: n.start + 2 * call })),
      ];
      sing(2, "Outro");
      backing(3);
      break;
    }
    case "i-stand-all-amazed":
      for (let verse = 1; verse <= 3; verse++) {
        sing(0, `Verse ${verse}`);
        backing(0);
        backing(1);
        sing(1, `Chorus ${verse}`);
        backing(2);
      }
      holdLast();
      break;
    case "mary-did-you-know":
      sing(0, "Verse 1");
      backing(0);
      sing(1);
      backing(1);
      sing(0, "Verse 2");
      backing(0);
      sing(2);
      backing(1);
      // The verse's last vocal note sustains into the first interlude bar.
      instrumental("Interlude", 2);
      sing(3, "Bridge");
      backing(3);
      bar("N.C.", "....");
      sing(0, "Verse 3");
      backing(0);
      sing(4);
      backing(1);
      bar("Am", "BPPPBPPP");
      instrumental("Outro", 4);
      break;
    case "o-come-all-ye-faithful":
      instrumental("Intro", 0);
      for (let verse = 1; verse <= 4; verse++) {
        sing(0, `Verse ${verse}`);
        backing(1);
        sing(1, `Refrain ${verse}`);
        backing(2);
      }
      holdLast();
      break;
    case "o-come-all-you-unfaithful": {
      instrumental("Intro", 0);
      for (let verse = 1; verse <= 4; verse++) {
        const leadIn = verse % 2 === 0;
        sing(leadIn ? 1 : 0, `Verse ${verse}`);
        backing(leadIn ? 2 : 1);
        if (leadIn) {
          sing(2, `Chorus ${verse / 2}`);
          const chorus = backing(3);
          // Both printed alternate endings are rests. Only the first
          // has two extra bars before the next vocal pickup.
          chorus[7].instrumental = true;
          if (verse === 2) {
            chorus[7].chord = "Dsus";
            section("Interlude");
            bar("D", "B--P--", true);
            bar("Dsus", "B--P--", true);
          } else {
            chorus[7].chord = "Dsus,D";
          }
        }
      }
      sing(3, "Bridge");
      backing(4);
      backing(5);
      sing(1, "Verse 5");
      backing(2)[6].chord = "Em";
      sing(4, "Final chorus");
      backing(3);
      backing(3)[7].chord = "Dsus";
      instrumental("Outro", 6);
      break;
    }
    case "oh-holy-night":
      for (let verse = 1; verse <= 2; verse++) {
        sing(0, `Verse ${verse}`);
        backing(0);
        backing(1);
        backing(2);
        sing(1, `Chorus ${verse}`);
        backing(3);
      }
      sing(1, "Final chorus");
      backing(3);
      sing(2, "Ending");
      backing(4);
      break;
    case "silent-night":
      for (let verse = 1; verse <= 3; verse++) {
        sing(0, `Verse ${verse}`);
        backing(0);
        backing(1);
        backing(2);
      }
      break;
    case "the-sound-of-silence":
      instrumental("Intro and pre-verse", 0);
      for (let verse = 1; verse <= 5; verse++) {
        sing(0, `Verse ${verse}`);
        backing(1);
        sing(verse === 5 ? 2 : 1);
        backing(verse === 5 ? 4 : verse % 2 === 0 ? 3 : 2);
      }
      break;
    default:
      if (!song.plan?.length) throw new Error(`No arrangement for ${song.slug}`);
      for (const { name, score, rhythm } of song.plan) {
        if (score === undefined) section(name);
        else sing(score, name);
        for (const pattern of rhythm) backing(pattern, score === undefined);
      }
  }
  sections.at(-1)!.end = time;
  return { bars, melody, sections, duration: time };
}
