import { SectionTitle } from "./Sheets";
import type { Song } from "./types";
import type { Bar } from "./practice";
import { memo } from "react";
import type { CueMask } from "./recall";

const strokes: Record<string, string> = { D: "↓", U: "↑", B: "B", P: "P", X: "×", ".": "·", "-": "" };
const names: Record<string, string> = { D: "down", U: "up", B: "bass", P: "pluck", X: "mute", ".": "rest" };

// Each slot is one eighth note. Beam adjoining eighths within the beat.
function Pattern({ pattern, meter }: { pattern: string; meter: string }) {
  const group = /^(6|9|12)\/8$/.test(meter) ? 3 : 2;
  const width = pattern.length * 36;
  const duration = (i: number) => 1 + (pattern.slice(i + 1).match(/^-*/)?.[0].length ?? 0);
  const eighth = (i: number) => i >= 0 && i < pattern.length && !"-.".includes(pattern[i]) && duration(i) === 1;
  return (
    <svg viewBox={`0 0 ${width} 91`} role="img" aria-label={Array.from(pattern, c => names[c] ?? "hold").join(", ")}>
      <path d={`M0 31H${width} M0 21V41 M${width} 21V41`} stroke="var(--sb-rule)" fill="none"/>
      {Array.from(pattern, (stroke, i) => {
        const length = duration(i);
        const next = (i + 1) % group !== 0 && eighth(i+1);
        const previous = i % group !== 0 && eighth(i-1);
        const count = group === 3 ? i+1 : i % 2 ? "&" : i/2+1;
        return <g key={i} transform={`translate(${i*36+18} 0)`} fill="currentColor">
          {stroke === "." ? <path d="M-4 27Q-5 33 4 27L0 39" fill="none" stroke="currentColor" strokeWidth="2.5"/> :
            stroke !== "-" && <>
              <path d="M-6 37 2 25H6L-2 37Z" stroke="currentColor" strokeWidth="1.7" fill={length >= 4 ? "var(--sb-bg)" : "currentColor"} />
              {length < 8 && <path d="M5 26V3" stroke="currentColor" strokeWidth="1.7" />}
              {(length === 3 || length === 6) && <circle cx="9" cy="35" r="1.8" />}
              {length === 1 && next && <path d="M4 3h38v4H4z"/>}
              {length === 1 && !previous && !next && <path d="M4 3q14 10 7 19Q14 14 4 10Z"/>}
            </>}
          <text textAnchor="middle" y="58" fontWeight={i%group ? 400 : 700} fontSize="13">{count}</text>
          <text textAnchor="middle" y="82" fontSize="18" fill="var(--sb-chord)" fontWeight="700">{strokes[stroke]}</text>
        </g>;
      })}
    </svg>
  );
}

export const Rhythm = memo(function Rhythm({ song, bar, targets, mask }: {
  song: Song; bar?: Bar; targets?: number[][][][]; mask?: CueMask;
}) {
  const patterns = [...new Set(song.rhythm.map(section => section.pattern))];
  const letters = Array.from(new Set(patterns.join("")));
  return (
    <div className="sb-rhythm">
      <div className="sb-patterns">
        {patterns.map((pattern, i) => (
          <div key={pattern}>
            <h3>Pattern {i+1}</h3>
            <Pattern pattern={pattern} meter={song.meter}/>
          </div>
        ))}
      </div>
      <p className="sb-legend">
        {letters.filter(c => names[c]).map(c => <span key={c}><b>{strokes[c]}</b> {names[c]}</span>)}
        <span>One bar per cell</span>
      </p>
      {song.rhythm.map((part, i) => (
        <section key={i}>
          <SectionTitle name={part.name} cueFreeName={part.cueFreeName} cue={`Pattern ${patterns.indexOf(part.pattern)+1}`} />
          <div className="sb-bars">
            {part.bars.trim().split(/\s+/).map((cell, j) =>
              <div key={j} aria-current={bar?.rhythm === i && bar.cell === j ? "step" : undefined}>
                {cell.split(",").map((chord, k) => {
                  const times = targets?.[i][j][k];
                  const masked = mask?.hideChord(times) && chord !== "N.C.";
                  return <b key={k} role="button" tabIndex={targets ? 0 : -1} data-shape={chord}
                    data-masked={masked || undefined}
                    aria-label={masked ? "Jump to bar " + (j + 1) : "Jump to " + chord + " chord"}
                    data-seek={times?.join(",")}>{chord}</b>;
                })}
              </div>
            )}
          </div>
          {part.note && <p>{part.note}</p>}
        </section>
      ))}
    </div>
  );
});
