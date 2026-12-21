import type { Arrangement, Vocal } from "./practice";
import type { Song } from "./types";

function mark(element: Element, starts: number[], label: string, focusable = true) {
  if (!starts.length) return;
  element.setAttribute("data-seek", starts.join(","));
  element.setAttribute("aria-label", `Jump to ${label}`);
  // A button hides all its descendants from the accessibility tree. Preserve
  // separately reachable verse syllables and chord symbols inside the note.
  const nested = !focusable && element.querySelector("[data-seek]");
  element.setAttribute("role", nested ? "group" : "button");
  if (focusable) element.setAttribute("tabindex", "0");
}

function markChord(element: Element, starts: number[], shape: string) {
  if (!starts.length) return;
  element.setAttribute("data-shape", shape);
  const text = element.textContent?.trim();
  mark(element, starts, text === shape ? `chord ${shape}` : `${text}, ${shape} shape`);
}

export function markScore(staffs: NodeListOf<HTMLDivElement>, song: Song, chart: Arrangement): void {
  const parts: Vocal[][][] = song.score.map(() => []);
  for (const event of chart.melody) {
    const passes = parts[event.part][event.note] ??= [];
    // A grace note and its principal note share the same printed target.
    const last = passes.at(-1);
    if (last && last.start + last.duration === event.start) last.duration += event.duration;
    else passes.push({ ...event });
  }
  const changes = chart.bars.flatMap(bar => bar.chord.split(",").map((shape, i, shapes) => ({
    start: bar.start + bar.duration * i / shapes.length, shape,
  })));
  const shapes = new Set(changes.map(change => change.shape));

  staffs.forEach((staff, part) => {
    // abcjs labels each SVG as a single image, which masks its controls.
    staff.querySelectorAll("svg").forEach(svg => svg.setAttribute("role", "group"));
    const notes = parts[part];
    let index = 0;
    let rest = 0;
    for (const group of staff.querySelectorAll("g.abcjs-note, g.abcjs-rest")) {
      const chord = group.querySelector(".abcjs-chord");
      if (group.classList.contains("abcjs-rest")) {
        if (!chord) continue;
        // Follow successive backing changes after the last sung note. A
        // leading rest belongs to the change immediately before note one.
        const previous = notes[index - 1];
        const slots = previous
          ? previous.map(n => changes.findIndex(c => c.start >= n.start + n.duration))
          : notes[0].map(n => changes.filter(c => c.start < n.start).length - 1);
        // Two alternative endings are printed consecutively on this staff.
        const endings = song.slug === "o-come-all-you-unfaithful" && part === 2;
        const pass = rest < 3 ? 0 : 1;
        const offset = endings && pass === 1 ? rest - 3 : rest;
        const targets = (endings ? [slots[pass]] : slots)
          .filter(slot => slot >= 0)
          .map(slot => changes[slot + offset])
          .filter(Boolean);
        rest++;
        // The Sound of Silence prints a second shape above the rest for
        // verses 2 and 4. Give each symbol just its own passes.
        const alternate = group.querySelector(".abcjs-annotation");
        for (const shape of new Set(targets.map(c => c.shape))) {
          const target = shape === targets[0].shape ? chord : alternate;
          if (target) markChord(target, targets.filter(c => c.shape === shape).map(c => c.start), shape);
        }
        continue;
      }

      rest = 0;
      const passes = notes[index++];
      if (!passes?.length) continue;
      const starts = passes.map(n => n.start);
      group.querySelectorAll(".abcjs-lyric tspan").forEach((text, row) => {
        const syllable = text.textContent?.trim();
        if (!syllable || !/\p{L}/u.test(syllable)) return;
        const times = passes.filter(n => (n.verse ?? 0) === row).map(n => n.start);
        mark(text, times, `${syllable} in ${song.score[part].cueFreeName ?? song.score[part].name}, row ${row + 1}`);
      });
      if (chord) {
        // Some capo scores already show guitar shapes. For a concert symbol
        // absent from the chart, read the shape at this exact chord change.
        const name = (chord.textContent ?? "").trim().replaceAll("♯", "#").replaceAll("♭", "b");
        const shape = song.capo && !shapes.has(name)
          ? changes.find(c => c.start === starts[0])?.shape ?? name : name;
        markChord(chord, starts, shape);
      }
      mark(group, starts, `note ${index} in ${song.score[part].cueFreeName ?? song.score[part].name}`, false);
    }
  });
}
