import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Dock, PlayPart, PrintButton } from "./PlayerControls";
import { usePractice } from "./usePractice";
import { Arrow, Star } from "./Artwork";
import { songs, trackNumber } from "./catalog";
import { Chords, GuitarTab, Score } from "./Sheets";
import { SheetActions } from "./SheetActions";
import { Rhythm } from "./Rhythm";
import type { Song } from "./types";

const tabs = ["Chords", "Sheet Music"] as const;
type Tab = typeof tabs[number];

function Heading({ song, printOnly }: { song: Song; printOnly?: boolean }) {
  return (
    <header className="sb-heading">
      <Star />
      <div>
        {printOnly ? <h2>{song.title}</h2> : <h1>{song.title}</h1>}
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

type Tool = "Listen" | "Rhythm" | "Tabs";

function ToolButton({ name, open, toggle }: { name: Tool; open: boolean; toggle: () => void }) {
  const glyph = {
    Listen: "M3 14v-3a7 7 0 1 1 14 0v3M3 12h3v6H4a1 1 0 0 1-1-1zm14 0h-3v6h2a1 1 0 0 0 1-1z",
    Rhythm: "M7 16V5l10-2v11M7 14c-5-2-7 4-3 4q3 0 3-3m10-3c-5-2-7 4-3 4q3 0 3-3",
    Tabs: "M2 4h16M2 10h16M2 16h16M6 2v16M14 2v16",
  };
  return <button type="button" className="sb-tool-toggle" aria-expanded={open}
    aria-controls={"sb-tool-" + name} onClick={toggle}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={glyph[name]} />
    </svg>
    {name}
    <span aria-hidden="true">{open ? "−" : "+"}</span>
  </button>;
}

export function SongPage({ index }: { index: number }) {
  const song = songs[index];
  const [tab, setTab] = useState<Tab>("Chords");
  const [open, setOpen] = useState({ Listen: false, Rhythm: false, Tabs: false });
  const [mounted, setMounted] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [ready, setReady] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const player = usePractice(song, mounted);
  const { video } = player;
  const { id, artist, note } = song.reference;
  const keepVideo = player.source === "YouTube" && video.playing;
  const toggle = (name: Tool) => {
    if (name === "Listen") setMounted(true);
    setOpen(previous => ({ ...previous, [name]: !previous[name] }));
  };

  function select(next: Tab) {
    if (tab === next) return;
    setReady(next !== "Sheet Music");
    setTab(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function print(name: string) {
    root.current!.dataset.print = name;
    window.print();
  }

  function toggleDrawer() {
    setDrawer(previous => !previous);
    requestAnimationFrame(() => {
      const button = drawer ? ".sb-drawer-trigger" : ".sb-tool-toggle";
      root.current?.querySelector<HTMLButtonElement>(button)?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    const reset = () => { if (root.current) delete root.current.dataset.print; };
    window.addEventListener("afterprint", reset);
    return () => window.removeEventListener("afterprint", reset);
  }, []);

  return (
    <div ref={root} className="sb-page" data-song={song.slug} data-drawer={drawer} data-video={keepVideo}
      data-loop-state={player.loop?.phase}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        if (player.loop && player.loop.phase !== "active") player.clearLoop();
        else if (drawer) toggleDrawer();
      }}>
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
      <div className="sb-controls">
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
        {player.chord && <span className="sb-live-chord" data-shape={player.chord} tabIndex={0}
          data-seek={player.chordStart} role="button" aria-label={"Jump to current chord " + player.chord}>
          {player.chord}
        </span>}
        <PrintButton name={tab} disabled={!ready} print={() => print(tab)} />
      </div>
      <div className="sb-view">
        <div role="tabpanel" id="sb-panel" aria-labelledby={`sb-tab-${tabs.indexOf(tab)}`}>
          <article className="sb-paper" data-tab={tab}>
            <Heading song={song} />
            {tab === "Chords" ? <Chords song={song} row={player.row} word={player.word} change={player.change}
              targets={player.targets?.lines} shape={player.chord} playing={player.playing} /> : <>
              <PlayPart player={player} mode="Melody"/>
              <Score song={song} onReady={setReady} note={player.note} playing={player.playing}
                melody={player.source === "Melody"} chart={player.chart} />
            </>}
            <footer><span>th-m.dev/songs/{song.slug}</span><span>{tab}</span></footer>
          </article>
        </div>
        <aside id="sb-tools" className="sb-tools" aria-label="Practice tools">
          <h2 className="sb-tools-title">Practice tools</h2>
          <ToolButton name="Listen" open={open.Listen} toggle={() => toggle("Listen")} />
          <div id="sb-tool-Listen" className="sb-listen" data-expanded={open.Listen} data-ready={video.ready}>
            {mounted && !video.ready && !video.error && <p role="status">Loading video…</p>}
            {mounted && <iframe title={`${song.title} — ${artist}`} ref={video.ref}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
              src={`https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`} />}
            {video.error && <p role="alert">{video.error}</p>}
          </div>
          <div className="sb-tool-body">
            {open.Listen && <div className="sb-player-info">
              <strong>{artist}</strong>
              <p>{note}</p>
              <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener">Open on YouTube ↗</a>
            </div>}
            <ToolButton name="Rhythm" open={open.Rhythm} toggle={() => toggle("Rhythm")} />
            <div id="sb-tool-Rhythm" hidden={!open.Rhythm}>
              {open.Rhythm && <>
                <div className="sb-tool-controls">
                  <PlayPart player={player} mode="Rhythm" />
                  <PrintButton name="Rhythm" print={() => print("Rhythm")} />
                </div>
                <div className="sb-paper" data-tab="Rhythm">
                  <Heading song={song} printOnly />
                  <Rhythm song={song} bar={player.source === "Rhythm" ? player.bar : undefined}
                    targets={player.targets?.rhythm} />
                </div>
              </>}
            </div>
            <ToolButton name="Tabs" open={open.Tabs} toggle={() => toggle("Tabs")} />
            <div id="sb-tool-Tabs" hidden={!open.Tabs}>
              {open.Tabs && <div className="sb-paper" data-tab="Tabs">
                <Heading song={song} printOnly />
                <PrintButton name="Guitar Tab" print={() => print("Tabs")} />
                <GuitarTab song={song} player={player} />
              </div>}
            </div>
            <a className="sb-credits" href="/songbook/credits.txt" target="_blank" rel="noopener">Instrument credits ↗</a>
          </div>
        </aside>
      </div>
      <Dock player={player} song={song} drawer={drawer} toggleDrawer={toggleDrawer} />
      <SheetActions root={root} jump={player.jump} capo={song.capo} loop={player.loop} />
    </div>
  );
}
