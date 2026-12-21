import { shapes } from "./shapes";

const strings = ["E", "A", "D", "G", "B", "e"];

export function Fretboard({ name, capo }: { name: string; capo: number }) {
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

  const shape = shapes[name.replaceAll("♯", "#").replaceAll("♭", "b")];
  if (!shape) return null;
  const positions = Array.from(shape, (fret, i) => {
    const label = i === 0 ? "low E" : i === 5 ? "high E" : strings[i];
    const action = fret === "x" ? "muted" : fret === "0" ? "open" : `fret ${fret}`;
    return `${label} ${action}`;
  });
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
          <text x="8" y="-8" fill="var(--brand-muted)" fontSize="10">{fret}</text>
        </g>
      ))}
      {strings.map((string, i) => {
        const fret = shape[i];
        return (
          <g key={string} transform={`translate(${24 + 24 * i} 0)`}>
            <path d="M0 55V147" stroke="var(--brand-ivory)" strokeOpacity=".64" strokeWidth={1.8 - i * .18} />
            {fret === "x" ? (
              <path d="M-4 38l8 8 M4 38l-8 8" stroke="var(--brand-muted)" strokeWidth="1.8" strokeLinecap="round" />
            ) : fret === "0" ? (
              <circle cy="42" r="4.6" fill="none" stroke="var(--color-info)" strokeWidth="1.8" />
            ) : (
              <circle cy={55 + (Number(fret) - .5) * 23} r="6.7" fill="var(--brand-gold)" />
            )}
            <text y="165" fontSize="12" fontWeight="500">{string}</text>
          </g>
        );
      })}
      {capo > 0
        ? <rect x="16" y="52" width="136" height="6" rx="3" fill="var(--color-info)" />
        : <rect x="22" y="53" width="124" height="4" rx="1" />}
    </svg>
  );
}
