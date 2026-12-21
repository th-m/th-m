import type { Practice } from "./usePractice";
import type { Song } from "./types";

export function PlayIcon({ pause }: { pause: boolean }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
    <path d={pause ? "M4 3h4v14H4zm8 0h4v14h-4z" : "M5 2.5v15l12-7.5z"} />
  </svg>;
}

export function PrintButton({ name, print, disabled }: { name: string; print: () => void; disabled?: boolean }) {
  return <button className="sb-print" aria-label={"Print " + name} type="button" disabled={disabled} onClick={print}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M6 8V3h12v5M6 17H3a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-3M6 14h12v7H6zM17 11h2"/>
    </svg>
    <span>Print</span>
  </button>;
}

export function PlayPart({ player, mode }: { player: Practice; mode: "Melody" | "Rhythm" }) {
  const active = player.source === mode && player.playing;
  return <div className="sb-practice">
    <button className="sb-action" type="button" disabled={!player.ready} onClick={() => player.play(mode)}>
      <PlayIcon pause={active} />{active ? "Pause" : "Play"} {mode.toLowerCase()}
    </button>
    <select aria-label={mode + " section"} disabled={!player.ready} value={player.section}
      onChange={e => player.chooseSection(Number(e.target.value), mode)}>
      <option value="-1">Full song</option>
      {player.sections.map((s,i) => <option key={i} value={i}>{s.name}</option>)}
    </select>
    {mode === "Melody" && <label className="sb-guitar-toggle">
      <input type="checkbox" checked={player.accompany} onChange={player.toggleGuitar} />
      Guitar during vocals
    </label>}
  </div>;
}

const clock = (seconds: number) => Math.floor(seconds/60) + ":" + String(Math.floor(seconds%60)).padStart(2,"0");

export function Dock({ player, song, drawer, toggleDrawer }: {
  player: Practice; song: Song; drawer: boolean; toggleDrawer: () => void;
}) {
  const { source, label, playing, duration, elapsed, loading } = player;
  const time = clock(elapsed) + " of " + clock(duration);
  const other = source === "Melody" ? "Rhythm" : "Melody";
  const ready = source === "YouTube" ? player.video.ready : player.ready;
  return <div className="sb-dock" role="region" aria-label="Playback" data-source={source}>
    {player.error && <p role="alert">{player.error}</p>}
    <div className="sb-transport">
      <button type="button" className="sb-transport-play" disabled={!ready}
        aria-label={playing ? "Pause playback" : "Start playback"} onClick={player.toggle}>
        <PlayIcon pause={playing} />
      </button>
      <div className="sb-now" aria-live="polite">
        <div><b>{source}</b><span>{loading ? "Loading…" : label}</span></div>
        <strong>{song.title}</strong>
      </div>
      <div className="sb-progress">
        <time>{clock(elapsed)}</time>
        <input type="range" aria-label="Playback position" aria-valuetext={time} min="0"
          max={duration || 1} step=".01" value={Math.min(duration,elapsed)} disabled={!ready || !duration}
          style={{ backgroundSize: (duration ? Math.min(100, elapsed / duration * 100) : 0) + "% 3px, 100% 100%" }}
          onChange={e => player.seek(Number(e.target.value))} />
        <time>{clock(duration)}</time>
      </div>
      {(source === "Melody" || source === "Rhythm") && <button className="sb-swap" type="button" onClick={player.changeMode}
        aria-label={"Switch to " + other} title={"Switch to " + other + " at this beat"}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 6h15l-4-4M18 14H3l4 4"/>
        </svg>
        {other}
      </button>}
      <button type="button" className="sb-drawer-trigger" aria-expanded={drawer} aria-controls="sb-tools" onClick={toggleDrawer}>
        {drawer ? "Close" : "Tools"} <span aria-hidden="true">{drawer ? "⌄" : "⌃"}</span>
      </button>
    </div>
  </div>;
}
