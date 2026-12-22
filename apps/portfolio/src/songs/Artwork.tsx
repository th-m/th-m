export function ViewIcon({ score }: { score: boolean }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {score ? <>
      <path d="M2 6h9M2 10h8M2 14h6M2 18h4M12 17V6l9-2v11M12 9l9-2"/>
      <g fill="currentColor" stroke="none"><ellipse cx="9.5" cy="17.5" rx="2.65" ry="2"/><ellipse cx="18.5" cy="15.5" rx="2.65" ry="2"/></g>
    </> : <>
      <path d="M3 4h18M3 10h18M3 16h18M3 21h18M3 4v17M9 4v17M15 4v17M21 4v17"/>
      <g fill="currentColor" stroke="none"><circle cx="9" cy="7" r="2.4"/><circle cx="15" cy="13" r="2.4"/><circle cx="21" cy="7" r="2.4"/></g>
    </>}
  </svg>;
}

export function Arrow() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55">
    <path d="M3 12h17m-7-7 7 7-7 7" />
  </svg>;
}

export function Star() {
  return (
    <svg aria-hidden="true" className="sb-star" viewBox="0 0 64 76" fill="currentColor">
      <path d="M32 0 36 30 61 36 36 40 32 76 28 40 3 36 28 30Z"/>
      <path d="M17 20 32 30 47 20 37 35 47 51 32 41 17 51 27 35Z"/>
      <path d="M32 14 34 33 48 36 34 37 32 58 30 37 16 36 30 33Z" fill="white"/>
      <path fill="none" stroke="currentColor" strokeWidth=".9" d="M21 9 28 24M43 9 36 24M7 26 21 32M57 26 43 32M8 46 21 40M56 46 43 40M21 63 28 46M43 63 36 46"/>
      <path d="m52 8 1.1 5.3L58 15l-4.9 1.3L52 22l-1.2-5.7L46 15l4.8-1.7ZM11 49l1 4 4 1-4 1-1 5-1-5-4-1 4-1Z"/>
      <circle cx="10" cy="18" r="1.35"/><circle cx="51" cy="56" r="1.35"/>
    </svg>
  );
}

export function Guitar() {
  const body = "M24 166C24 42 105 -22 210 27C255 48 252 77 326 50S451 69 451 166S400 309 326 282S255 284 210 305C105 354 24 290 24 166Z";
  return (
    <svg className="sb-guitar" aria-hidden="true" viewBox="0 0 680 326" fill="none" stroke="currentColor">
      <defs>
        <pattern id="grain" width="6" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 1h6M0 4h6" strokeOpacity=".16" strokeWidth=".7" />
        </pattern>
        <linearGradient id="spruce" x1="0" x2="1" y1=".3" y2=".9">
          <stop stopColor="#4e3820" /><stop offset=".55" stopColor="#241c11" /><stop offset="1" stopColor="#80633b" />
        </linearGradient>
      </defs>
      <g transform="translate(4 24) rotate(-12 300 170)">
        <path d={body} fill="#100e0b" transform="translate(-8 10)" strokeOpacity=".5" />
        <path d={body} fill="url(#spruce)" strokeWidth="2" />
        <path d={body} fill="url(#grain)" transform="translate(6 7) scale(.975 .958)" />
        <path d="M318 242q-46 23-98-1c-19-8-19 40 35 31 61-9 66 12 98 5 46-10 42-60 36-83h-27q-17 36-44 48Z" fill="#17120f" strokeOpacity=".4"/>
        <circle cx="284" cy="166" r="55" fill="#090805" />
        {[59,62,70,74,76].map((r) => <circle key={r} cx="284" cy="166" r={r} />)}
        <circle cx="284" cy="166" r="66" strokeWidth="5" strokeDasharray="1.2 2.8" />
        <path fill="#130f09" d="M343 140 737 148V184L343 192Z"/>
        {[352,369,387,406,426,447,469,493,518,545,574,605,638,673,710].map((x) =>
          <path key={x} d={`M${x} ${140+(x-343)/50}V${192-(x-343)/50}`} strokeOpacity=".8" />)}
        {[398,481,559,656].map((x) => <circle key={x} cx={x} cy="166" r="2.8" fill="currentColor"/>)}
        <path d="M122 99 Q115 140 108 151V181Q115 192 122 233H141V99Z" fill="#130f09"/>
        <path d="M132 136 135 196" strokeWidth="3" />
        {Array.from({ length: 6 }, (_, i) => (
          <g key={i}>
            <circle cx="123" cy={143+i*9.2} r="2.2" fill="currentColor" />
            <path d={`M123 ${143+i*9.2}L729 ${151+i*6}`} stroke="#ffe3ae" strokeWidth={1.35-i*.14} />
          </g>
        ))}
      </g>
    </svg>
  );
}
