import { hand, type Finger } from "./fingerings";
import { shapeName, shapes } from "./shapes";

const strings = ["E", "A", "D", "G", "B", "e"];
const stringName = (i: number) => i === 0 ? "low E" : i === 5 ? "high E" : strings[i];

type Transition = { from: Finger[]; keep: number[]; progress: number };
type Props = { name: string; capo: number; frets?: string; transition?: Transition };

// A single marker stretches across the strings for a barre. The destination
// remains visible as the hand travels, even when the player pauses mid-move.
function marker(finger: Finger, held: boolean) {
  const { from, to, fret, number } = finger;
  const x = 24 + from * 24, width = (to - from) * 24, y = 55 + (fret - .5) * 23;
  return <g transform={`translate(${x} ${y})`}>
    <rect x="-9" y="-9" width={18 + width} height="18" rx="9"
      fill={held ? "var(--color-info)" : "var(--brand-gold)"}
      stroke={held ? "var(--brand-ivory)" : "none"} strokeWidth="1.5" />
    <text x={width / 2} y="4.5" fill="var(--color-foreground-inverse)" fontWeight="700" fontSize="14">{number}</text>
  </g>;
}

function FingerMove({ finger, transition }: { finger: Finger; transition: Transition }) {
  const start = transition.from.find(f => f.number === finger.number);
  const t = transition.progress;
  const interpolate = (a: number, b: number) => a + t * (b - a);
  const moving = start && {
    number: finger.number,
    from: interpolate(start.from, finger.from),
    to: interpolate(start.to, finger.to),
    fret: interpolate(start.fret, finger.fret),
  };
  return <g className="sb-finger-motion" opacity={start ? 1 : t}>
    {marker(moving ?? finger, false)}
  </g>;
}

export function Fretboard({ name, capo, frets = shapes[shapeName(name)], transition }: Props) {
  if (name === "N.C.") {
    return (
      <svg viewBox="0 0 168 82" role="img" aria-label="No chord. Rest the guitar."
        textAnchor="middle" fontFamily="var(--font-sans)">
        <path fill="var(--brand-gold)" d="M79 5l11 11-6 9 6 7q-12-4-6 7-12-11 0-11l-6-7 6-9Z" />
        <text x="84" y="56" fill="var(--brand-ivory)" fontSize="17" fontWeight="600">No chord</text>
        <text x="84" y="74" fill="var(--brand-muted)" fontSize="12">Rest the guitar</text>
      </svg>
    );
  }

  if (!frets) return null;
  const fingers = hand(name, frets);
  const positions = Array.from(frets, (fret, i) => {
    const finger = fingers.find(f => f.from <= i && f.to >= i && f.fret === Number(fret));
    const action = fret === "x" ? "muted" : fret === "0" ? "open" : `fret ${fret} finger ${finger?.number}`;
    return `${stringName(i)} ${action}`;
  });
  const barre = fingers.find(f => f.to > f.from);
  if (barre) positions.push(`barre finger ${barre.number} from ${stringName(barre.from)} to ${stringName(barre.to)}`);
  const moving = transition && transition.progress > 0 && transition.progress < 1
    ? fingers.filter(f => !transition.keep.includes(f.number)) : [];
  const legend = capo ? ` Count frets from the capo at fret ${capo}.` : "";
  return (
    <svg viewBox="0 0 168 172" role="img" aria-label={`${name} chord.${legend} ${positions.join(", ")}.`}
      fill="var(--brand-ivory)" fontFamily="var(--font-mono)" textAnchor="middle">
      <text x={capo ? 16 : 84} y="21" textAnchor={capo ? "start" : "middle"}
        fontSize="19" fontFamily="var(--font-sans)" fontWeight="600">{name}</text>
      {capo > 0 && <text x="152" y="20" textAnchor="end" fontSize="12" fill="var(--color-info)">Capo {capo}</text>}
      <path d="M8 29H160" stroke="var(--brand-muted)" strokeOpacity=".3" />
      {[1, 2, 3, 4].map(fret => (
        <g key={fret} transform={`translate(0 ${55 + 23 * fret})`}>
          <path d="M24 0H144" stroke="var(--brand-muted)" strokeOpacity=".65" />
        <text x="8" y="-7" fill="var(--brand-muted)" fontSize="13">{fret}</text>
        </g>
      ))}
      {strings.map((string, i) => {
        const fret = frets[i];
        return (
          <g key={string} transform={`translate(${24 + 24 * i} 0)`}>
            <path d="M0 55V147" stroke="var(--brand-ivory)" strokeOpacity=".64" strokeWidth={1.8 - i * .18} />
            {fret === "x" ? (
              <path d="M-4 38l8 8 M4 38l-8 8" stroke="var(--brand-muted)" strokeWidth="1.8" strokeLinecap="round" />
            ) : fret === "0" ? (
              <circle cy="42" r="4.6" fill="none" stroke="var(--color-info)" strokeWidth="1.8" />
            ) : null}
            <text y="165" fontSize="14" fontWeight="500">{string}</text>
          </g>
        );
      })}
      {capo > 0
        ? <rect x="16" y="52" width="136" height="6" rx="3" fill="var(--color-info)" />
        : <rect x="22" y="53" width="124" height="4" rx="1" />}
      {fingers.map(f => <g key={f.number} className={moving.includes(f) ? "sb-finger-target" : undefined}>
        {marker(f, !!transition?.keep.includes(f.number))}
      </g>)}
      {transition && moving.map(f => <FingerMove key={f.number} finger={f} transition={transition} />)}
    </svg>
  );
}
