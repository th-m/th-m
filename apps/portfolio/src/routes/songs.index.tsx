import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { songs, songSearch } from "../songs/catalog";
import { Guitar, Arrow } from "../songs/Artwork";
import "../songs/songbook.css";

const christmasSongbook = "https://songbook.soundsculpt.app/?filter=christmas";

export const Route = createFileRoute("/songs/")({
  validateSearch: songSearch,
  head: () => ({
    meta: [
      { title: "Songbook — Thomas Valadez" },
      { name: "description", content: "Songs for guitar and voice with printable chords, rhythm charts, tablature, vocal scores and recordings." },
    ],
    links: [{ rel: "canonical", href: "https://th-m.dev/songs" }],
  }),
  component: Songbook,
});

function Songbook() {
  const { filter } = Route.useSearch();

  // Returning from an individual song can bypass the Netlify redirect.
  useEffect(() => {
    if (filter === "christmas") {
      window.location.replace(christmasSongbook);
    }
  }, [filter]);

  return (
    <div className="sb-catalog">
      <header>
        <Guitar />
        <p className="sb-label">Guitar &amp; voice</p>
        <h1>Songbook</h1>
        <p className="sb-intro">Chords, rhythm, guitar tabs and vocal scores.<br />Listen, play along or print a sheet.</p>
      </header>
      <div className="sb-contents sb-label">
        <h2>Contents</h2>
        <nav className="sb-filters" aria-label="Song collections">
          <Link to="/songs" search={{}}>All songs</Link>
          <a href={christmasSongbook}>Christmas</a>
        </nav>
        <span>{songs.length} songs</span>
      </div>
      <ol style={{ gridTemplateRows: `repeat(${Math.ceil(songs.length / 2)}, auto)` }}>
        {songs.map(song => (
          <li key={song.slug} value={Number(song.track)}>
            <Link to="/songs/$slug" params={{ slug: song.slug }}>
              <span className="sb-track">{song.track}</span>
              <span className="sb-name">
                <span className="sb-title">{song.title}</span>
                {song.labels?.includes("christmas") && <span className="sb-tag">Christmas</span>}
              </span>
              <span className="sb-signature" aria-label={`Key ${song.key}, time ${song.meter}`}>
                <strong>{song.key}</strong><span>{song.meter}</span>
              </span>
              <Arrow />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
