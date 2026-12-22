import { Link, useHydrated, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Dock, PlayPart, PrintButton, Tempo } from "./PlayerControls";
import { AudioParts, DrawerHead, PracticeKeys, ToolGrid, ViewIcon, useDrawerSwipe, useMobilePractice, type Tool } from "./MobilePractice";
import { useLyricCopy } from "./LyricEditor";
import { usePractice } from "./usePractice";
import { Arrow, Star } from "./Artwork";
import { ChordShapes } from "./ChordShapes";
import { Guidance, PracticeSwitch, useLesson } from "./GuidedPractice";
import { christmasSongs, songs, trackNumber } from "./catalog";
import { resources } from "./resources";
import { Chords, GuitarTab, Score } from "./Sheets";
import { SheetActions } from "./SheetActions";
import { Rhythm } from "./Rhythm";
import type { Song } from "./types";

const tabs = ["Chords", "Sheet Music"] as const;
type Tab = typeof tabs[number];

function SongDetails({ song, rate }: { song: Song; rate?: number }) {
  return (
    <dl>
      <div><dt>Key</dt><dd>{song.key}</dd></div>
      {song.capo > 0 && <div><dt>Capo</dt><dd>{song.capo}</dd></div>}
      <div><dt>Time</dt><dd>{song.meter}</dd></div>
      <div><dt>Tempo</dt><dd>{song.pulse ?? "♩"} {rate ? Math.round(song.bpm * rate) / 100 : "= " + song.bpm}</dd></div>
    </dl>
  );
}

function Heading({ song, printOnly, lyrics }: { song: Song; printOnly?: boolean; lyrics?: ReactNode }) {
  const links = resources[song.slug];
  const [viewer, setViewer] = useState<"external" | "closed" | "open">("external");
  const reading = viewer === "open";
  useEffect(() => {
    if (!printOnly && links?.lyricScore && navigator.pdfViewerEnabled) setViewer("closed");
  }, [printOnly, links]);
  return <>
    <header className="sb-heading">
      <Star />
      <div>
        {printOnly ? <h2>{song.title}</h2> : <h1>{song.title}</h1>}
        <p>{song.credit}</p>
        {!printOnly && links?.lyrics && <div className="sb-song-links">
          {viewer !== "external"
            ? <button type="button" aria-expanded={reading} aria-controls="sb-lyric-score"
                onClick={() => setViewer(reading ? "closed" : "open")}>{reading ? "Hide lyrics" : "Full lyrics"}</button>
            : <a href={links.lyrics} target="_blank" rel="noopener">Full lyrics ↗</a>}
          {links.bells && <a href={links.bells} target="_blank" rel="noopener">Handbell guide ↗</a>}
          {lyrics}
        </div>}
      </div>
      <SongDetails song={song} />
    </header>
    {viewer !== "external" && links?.lyricScore && <section id="sb-lyric-score" hidden={!reading}
      aria-label="Children’s Songbook score">
      {reading && <>
        <div className="sb-song-links">
          <span>Children’s Songbook</span>
          <a href={links.lyrics} target="_blank" rel="noopener">Text only ↗</a>
          <a href={links.lyricScore} target="_blank" rel="noopener">Open PDF ↗</a>
        </div>
        <object type="application/pdf" data={links.lyricScore + "#view=FitH"}
          aria-label={song.title + " — lyrics, chords and music"}>
          <a href={links.lyrics} target="_blank" rel="noopener">Read the full lyrics on the Church website ↗</a>
        </object>
      </>}
    </section>}
  </>;
}

function ToolButton({ name, open, toggle }: { name: Tool; open: boolean; toggle: () => void }) {
  const glyph = {
    Listen: "M3 14v-3a7 7 0 1 1 14 0v3M3 12h3v6H4a1 1 0 0 1-1-1zm14 0h-3v6h2a1 1 0 0 0 1-1z",
    Rhythm: "M7 16V5l10-2v11M7 14c-5-2-7 4-3 4q3 0 3-3m10-3c-5-2-7 4-3 4q3 0 3-3",
    Tabs: "M2 4h16M2 10h16M2 16h16M6 2v16M14 2v16",
    Shapes: "M2 3h16M2 10h16M2 17h16M4 2v16M10 2v16M16 2v16M8 6.5h4M2 13.5h4",
    Resources: "M3 3h5l2 3h7v10H3zM3 8h14",
  };
  return <button type="button" className="sb-tool-toggle" aria-expanded={open}
    aria-controls={"sb-tool-" + name} onClick={toggle}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={glyph[name]} />
    </svg>
    {name === "Shapes" ? "Chord Shapes" : name === "Resources" ? "Song resources" : name}
    <span aria-hidden="true">{open ? "−" : "+"}</span>
  </button>;
}

export function SongPage({ index }: { index: number }) {
  const { song, action, editor, revision } = useLyricCopy(songs[index]);
  return <>
    <SongReader index={index} song={song} key={revision}
      lyrics={action} />
    {editor}
  </>;
}

function SongPager({ index }: { index: number }) {
  const { filter } = useSearch({ from: "/songs/$slug" });
  const selected = useHydrated() && filter ? christmasSongs.indexOf(songs[index]) : -1;
  const list = selected >= 0 ? christmasSongs : songs;
  const position = selected >= 0 ? selected : index;
  const search = selected >= 0 ? { filter } : {};

  return (
    <nav className="sb-pager" aria-label="Songbook">
      <Link to="/songs" search={search}><Arrow /> {selected >= 0 ? "Christmas songs" : "All songs"}</Link>
      <div>
        {[-1, 1].map(step => {
          const other = list[(position + step + list.length) % list.length];
          return <Link key={step} to="/songs/$slug" params={{ slug: other.slug }} search={search} title={other.title}
            aria-label={`${step < 0 ? "Previous" : "Next"} song, ${other.title}`}><Arrow /></Link>;
        })}
        <span>{trackNumber(position)} / {list.length}</span>
      </div>
    </nav>
  );
}

function SongReader({ song, index, lyrics }: { song: Song; index: number; lyrics: ReactNode }) {
  const [tab, setTab] = useState<Tab>("Chords");
  const [panels, setOpen] = useState({ Listen: false, Rhythm: false, Tabs: false, Shapes: false, Resources: false });
  const links = resources[song.slug];
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const { mobile, expanded, open: drawer, detail, show } = useMobilePractice(root);
  const open = mobile ? {
    Listen: detail === "Listen", Rhythm: detail === "Rhythm", Tabs: detail === "Tabs",
    Shapes: detail === "Shapes", Resources: detail === "Resources",
  } : panels;
  const player = usePractice(song, mounted, mobile);
  const { video } = player;
  const { id, artist, note, start } = song.reference;
  const keepVideo = player.source === "YouTube" && video.playing;
  const scrollTool = (name: Tool) => requestAnimationFrame(() => {
    const body = root.current?.querySelector<HTMLElement>(".sb-tool-body");
    const header = root.current?.querySelector('[aria-controls="sb-tool-' + name + '"]');
    if (body && header) body.scrollTop += header.getBoundingClientRect().top - body.getBoundingClientRect().top;
  });
  function showShapes() {
    if (mobile) return show("full", "Shapes");
    setOpen(current => ({ ...current, Shapes: true }));
    scrollTool("Shapes");
  }
  function closeDrawer() {
    if (!mobile) return;
    lesson.setTempoOpen(false);
    show("closed");
  }
  const lesson = useLesson(song, player, showShapes, closeDrawer, mobile ? () => show("quick") : undefined);
  const resizeDrawer = () => show(expanded ? "quick" : "full");
  const swipe = useDrawerSwipe(expanded, resizeDrawer, closeDrawer);
  const { mask } = lesson;
  const toggle = (name: Tool) => {
    if (name === "Listen") setMounted(true);
    if (mobile) return show("full", name);
    if (name !== "Listen" && !open[name]) scrollTool(name);
    setOpen(previous => ({ ...previous, [name]: !previous[name] }));
  };

  function select(next: Tab) {
    if (tab === next) return;
    if (expanded) closeDrawer();
    setReady(next !== "Sheet Music");
    setTab(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function print(name: string) {
    root.current!.dataset.print = name;
    window.print();
  }

  function toggleLoop() {
    if (player.loop) return player.clearLoop();
    player.beginLoop();
    if (detail !== "Rhythm") closeDrawer();
  }

  useEffect(() => {
    const reset = () => { if (root.current) delete root.current.dataset.print; };
    window.addEventListener("afterprint", reset);
    return () => window.removeEventListener("afterprint", reset);
  }, []);

  const liveChord = player.chord && (!mask || mask.chords.has(player.chordStart!)) &&
    <span className="sb-live-chord" data-shape={player.chord} tabIndex={0}
      data-seek={player.chordStart} role="button" aria-label={"Jump to current chord " + player.chord}>
      {player.chord}
    </span>;
  const printView = <PrintButton name={tab} disabled={!ready} print={() => print(tab)} />;
  const printRhythm = <PrintButton name="Rhythm" print={() => print("Rhythm")} />;
  const printTabs = <PrintButton name="Guitar Tab" print={() => print("Tabs")} />;
  return (
    <div ref={root} className="sb-page" data-song={song.slug} data-drawer={drawer} data-video={keepVideo}
      data-mobile={mobile} data-console={expanded} data-detail={detail}
      data-loop-state={player.loop?.phase} data-recall={mask?.stage}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        if (drawer && lesson.tempoOpen) lesson.setTempoOpen(false);
        else if (detail) show("full");
        else if (expanded) show("quick");
        else if (drawer) closeDrawer();
        else if (player.loop && player.loop.phase !== "active") player.clearLoop();
      }}>
      <SongPager index={index} />
      <div className="sb-view">
        <article className="sb-paper" data-tab={tab} data-lyric-cues={links?.lyrics && song === songs[index] ? true : undefined}>
          <Heading song={song} lyrics={lyrics} />
          <div className="sb-controls">
            {mobile && <h1>{song.title}</h1>}
            <div role="tablist" aria-label="Song views" className="sb-tabs">
              {tabs.map((name, i) => (
                <button key={name} type="button" id={`sb-tab-${i}`} aria-selected={tab === name}
                  role="tab" aria-controls="sb-panel" aria-label={name} title={name} tabIndex={tab === name ? 0 : -1}
                  onClick={() => select(name)}
                  onKeyDown={(event) => {
                    const to = { ArrowRight: i+1, ArrowLeft: i-1, Home: 0, End: tabs.length-1 }[event.key];
                    if (to === undefined) return;
                    event.preventDefault();
                    const next = (to + tabs.length) % tabs.length;
                    select(tabs[next]);
                    document.getElementById(`sb-tab-${next}`)?.focus({ preventScroll: true });
                  }}>
                  {mobile ? <ViewIcon score={i === 1} /> : name}
                </button>
              ))}
            </div>
            {!mobile && liveChord}
            <SongDetails song={song} rate={mobile ? player.tempo : undefined} />
            {mobile && <AudioParts player={player} />}
          </div>
          <Guidance lesson={lesson} player={player} song={song} />
          <div role="tabpanel" id="sb-panel" aria-labelledby={`sb-tab-${tabs.indexOf(tab)}`}>
            {tab === "Chords" ? <Chords song={song} row={player.row} word={player.word} change={player.change}
              targets={player.targets?.lines} shape={player.chord} playing={player.playing} mask={mask} /> : <>
              <PlayPart player={player} mode="Melody"/>
              <Score song={song} onReady={setReady} note={player.note} playing={player.playing}
                melody={player.source === "Melody"} chart={player.chart} mask={mask} />
            </>}
          </div>
          <footer><span>th-m.dev/songs/{song.slug}</span><span>{tab}</span></footer>
        </article>
        <aside id="sb-tools" className="sb-tools" aria-label="Practice tools" {...(mobile && swipe)}>
          {mobile ? <DrawerHead expanded={expanded} detail={detail}
            close={closeDrawer} resize={resizeDrawer} back={() => show("full")}>
            {open.Rhythm ? printRhythm : open.Tabs ? printTabs : printView}
          </DrawerHead> : <>
          <div className="sb-tool-head">
            <h2 className="sb-tools-title">Practice tools</h2>
            {printView}
          </div>
          <PracticeSwitch label="Guided practice" checked={!!lesson.step} toggle={lesson.guide}
            disabled={!player.ready} icon="M10 5Q6 3 2 4v12q4-1 8 1 4-2 8-1V4q-4-1-8 1v12" />
          <ToolButton name="Listen" open={open.Listen} toggle={() => toggle("Listen")} />
          </>}
          <div id="sb-tool-Listen" className="sb-listen" data-expanded={open.Listen} data-ready={video.ready}>
            {mounted && !video.ready && !video.error && <p role="status">Loading video…</p>}
            {mounted && <iframe title={`${song.title} — ${artist}`} ref={video.ref}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin" allowFullScreen
              src={`https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(window.location.origin)}${start ? "&start=" + start : ""}`} />}
            {video.error && <p role="alert">{video.error}</p>}
          </div>
          <div className="sb-tool-body" id="sb-tool-content">
            {mobile && <>
              <PracticeKeys player={player} lesson={lesson} loop={toggleLoop} />
              {player.source !== "YouTube" && <Tempo player={player} lesson={lesson} bpm={song.bpm} mobile />}
              {!detail && <ToolGrid select={toggle} resources={!!links} />}
            </>}
            {open.Listen && <div className="sb-player-info">
              <strong>{artist}</strong>
              <p>{note}</p>
              <a href={`https://www.youtube.com/watch?v=${id}${start ? "&t=" + start + "s" : ""}`} target="_blank" rel="noopener">Open on YouTube ↗</a>
            </div>}
            {!mobile && <ToolButton name="Rhythm" open={open.Rhythm} toggle={() => toggle("Rhythm")} />}
            <div id="sb-tool-Rhythm" hidden={!open.Rhythm}>
              {open.Rhythm && <>
                <div className="sb-tool-controls">
                  <PlayPart player={player} mode="Rhythm" />
                  {!mobile && printRhythm}
                </div>
                <div className="sb-paper" data-tab="Rhythm">
                  <Heading song={song} printOnly />
                  <Rhythm song={song} bar={player.source === "Rhythm" ? player.bar : undefined}
                    targets={player.targets?.rhythm} mask={mask} />
                </div>
              </>}
            </div>
            {!mobile && <ToolButton name="Tabs" open={open.Tabs} toggle={() => toggle("Tabs")} />}
            <div id="sb-tool-Tabs" hidden={!open.Tabs}>
              {open.Tabs && <div className="sb-paper" data-tab="Tabs">
                <Heading song={song} printOnly />
                {!mobile && printTabs}
                <GuitarTab song={song} player={player} />
              </div>}
            </div>
            {!mobile && <ToolButton name="Shapes" open={open.Shapes} toggle={() => toggle("Shapes")} />}
            <div id="sb-tool-Shapes" hidden={!open.Shapes}>
              <ChordShapes song={song} player={player} animate={lesson.animate}
                setAnimate={lesson.setAnimate} masked={!!mask} />
            </div>
            {!mobile && <>
            <PracticeSwitch label="Sing & Strum" checked={lesson.coordinate} toggle={lesson.toggleCoordination}
              icon="M2 8v4m4-8v12m4-14v16m4-12v8m4-6v4" />
            <PracticeSwitch label="Play from memory" checked={lesson.memory} toggle={lesson.toggleMemory}
              icon="M2 3h16v14H2zM6 7h8M6 10h5M6 13h2" />
            </>}
            {links && <>
              {!mobile && <ToolButton name="Resources" open={open.Resources} toggle={() => toggle("Resources")} />}
              <div id="sb-tool-Resources" hidden={!open.Resources}>
                {links.bells && <a href={links.bells} target="_blank" rel="noopener">Printable handbell guide ↗</a>}
                {links.links.map(({ label, href, media }) => (
                  <a key={href} href={href} target="_blank" rel="noopener"
                    onClick={media && player.playing ? player.toggle : undefined}>{label} ↗</a>
                ))}
              </div>
            </>}
            {(!mobile || open.Listen) && <a className="sb-credits" href="/songbook/credits.txt" target="_blank" rel="noopener">Instrument credits ↗</a>}
          </div>
        </aside>
      </div>
      <Dock player={player} song={song} drawer={drawer} mobile={mobile} chord={liveChord}
        toggleDrawer={drawer ? closeDrawer : () => show("quick")} lesson={lesson} />
      <SheetActions root={root} jump={player.jump} capo={song.capo} loop={player.loop} />
    </div>
  );
}
