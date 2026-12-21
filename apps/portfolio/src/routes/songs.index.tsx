import { createFileRoute, Link } from "@tanstack/react-router";
import { songs, trackNumber } from "../songs/catalog";
import { Guitar, Arrow } from "../songs/Artwork";
import "../songs/songbook.css";

export const Route = createFileRoute("/songs/")({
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
  return (
    <div className="sb-catalog">
      <header>
        <Guitar />
        <p className="sb-label">Guitar &amp; voice</p>
        <h1>Songbook</h1>
        <p className="sb-intro">Chords, rhythm, guitar tabs and vocal scores.<br />Listen, play along or print a sheet.</p>
      </header>
      <div className="sb-contents sb-label">
        <h2>Contents</h2><span>{songs.length} songs</span>
      </div>
      <ol style={{ gridTemplateRows: `repeat(${Math.ceil(songs.length / 2)}, auto)` }}>
        {songs.map((song, index) => (
          <li key={song.slug}>
            <Link to="/songs/$slug" params={{ slug: song.slug }}>
              <span className="sb-track">{trackNumber(index)}</span>
              <span className="sb-title">{song.title}</span>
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
