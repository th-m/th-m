import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Arrow, Star } from "./Artwork";
import { songs, trackNumber } from "./catalog";
import { Chords, GuitarTab, Score } from "./Sheets";
import { Rhythm } from "./Rhythm";
import type { Song } from "./types";

const tabs = ["Chords", "Listen", "Rhythm", "Guitar Tab", "Sheet Music"] as const;
type Tab = typeof tabs[number];

function Heading({ song }: { song: Song }) {
  return (
    <header className="sb-heading">
      <Star />
      <div>
        <h1>{song.title}</h1>
        <p>{song.credit}</p>
      </div>
      <dl>
        <div><dt>Key</dt><dd>{song.key}</dd></div>
        {song.capo > 0 && <div><dt>Capo</dt><dd>{song.capo}</dd></div>}
        <div><dt>Time</dt><dd>{song.meter}</dd></div>
        <div><dt>Tempo</dt><dd>{song.pulse ?? "♩"} = {song.bpm}</dd></div>
      </dl>
    </header>
  );
}

function Player({ song, mini, close }: { song: Song; mini: boolean; close: () => void }) {
  const { id, artist, note } = song.reference;
  return (
    <aside className="sb-player" aria-label="Reference recording">
      <div className="sb-player-label">
        <span>{mini ? artist : "Play along"}</span>
        {mini && <button type="button" aria-label="Close player and stop playback" onClick={close}>×</button>}
      </div>
      <iframe title={`${song.title} — ${artist}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
        src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`} />
      <div className="sb-player-info">
        <h2>{artist}</h2>
        <p>{note}</p>
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener">Open on YouTube ↗</a>
      </div>
    </aside>
  );
}

export function SongPage({ index }: { index: number }) {
  const song = songs[index];
  const [tab, setTab] = useState<Tab>("Chords");
  const [player, setPlayer] = useState(false);
  const [ready, setReady] = useState(true);
  const toolbar = useRef<HTMLDivElement>(null);
  const listen = tab === "Listen";
  const mini = player && !listen;

  function select(next: Tab) {
    if (tab === next) return;
    if (next === "Listen") setPlayer(true);
    setReady(next !== "Sheet Music");
    setTab(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  useEffect(() => {
    const active = toolbar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (active && active.offsetParent) active.parentElement!.scrollLeft = active.offsetLeft - 12;
  }, [tab]);

  return (
    <div className={`sb-page${mini ? " sb-mini" : ""}`} data-song={song.slug}>
      <nav className="sb-pager" aria-label="Songbook">
        <Link to="/songs"><Arrow /> All songs</Link>
        <div>
          {[-1, 1].map((step) => {
            const other = songs[(index + step + songs.length) % songs.length];
            return <Link key={step} to="/songs/$slug" params={{ slug: other.slug }} title={other.title}
              aria-label={`${step < 0 ? "Previous" : "Next"} song, ${other.title}`}><Arrow /></Link>;
          })}
          <span>{trackNumber(index)} / {songs.length}</span>
        </div>
      </nav>
      <div className="sb-controls" ref={toolbar}>
        <div role="tablist" aria-label="Song views" className="sb-tabs">
          {tabs.map((name, i) => (
            <button key={name} type="button" id={`sb-tab-${i}`} aria-selected={tab === name}
              role="tab" aria-controls="sb-panel" tabIndex={tab === name ? 0 : -1}
              onClick={() => select(name)}
              onKeyDown={(event) => {
                const to = { ArrowRight: i+1, ArrowLeft: i-1, Home: 0, End: tabs.length-1 }[event.key];
                if (to === undefined) return;
                event.preventDefault();
                const next = (to + tabs.length) % tabs.length;
                select(tabs[next]);
                document.getElementById(`sb-tab-${next}`)?.focus({ preventScroll: true });
              }}>
              {name}
            </button>
          ))}
        </div>
        {!listen && <button className="sb-print" aria-label={`Print ${tab}`} type="button" disabled={!ready}
          onClick={() => window.print()}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
            <path d="M6 8V3h12v5M6 17H3a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-3M6 14h12v7H6zM17 11h2"/>
          </svg>
          <span>Print</span>
        </button>}
      </div>
      <div className="sb-view" role="tabpanel" id="sb-panel" aria-labelledby={`sb-tab-${tabs.indexOf(tab)}`}>
        {player && <Player song={song} mini={mini} close={() => setPlayer(false)} />}
        <article className="sb-paper" data-tab={tab}>
          <Heading song={song} />
          {tab === "Chords" && <Chords song={song} />}
          {tab === "Rhythm" && <Rhythm song={song} />}
          {tab === "Guitar Tab" && <GuitarTab song={song} />}
          {tab === "Sheet Music" && <Score song={song} onReady={setReady} />}
          {!listen && <footer><span>th-m.dev/songs/{song.slug}</span><span>{tab}</span></footer>}
        </article>
      </div>
    </div>
  );
}
