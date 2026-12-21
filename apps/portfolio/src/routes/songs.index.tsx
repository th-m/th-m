import { createFileRoute, Link, useHydrated } from "@tanstack/react-router";
import { christmasSongs, songs, songSearch } from "../songs/catalog";
import type { SongLabel } from "../songs/types";
import { Guitar, Arrow } from "../songs/Artwork";
import "../songs/songbook.css";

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
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  // Static HTML always contains the full catalog, including on shared links.
  const filter = useHydrated() ? search.filter : undefined;
  const visible = filter ? christmasSongs : songs;

  function select(next?: SongLabel) {
    void navigate({ search: previous => ({ ...previous, filter: next }), resetScroll: false });
  }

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
        <div className="sb-filters" role="group" aria-label="Filter songs">
          <button type="button" aria-pressed={!filter} onClick={() => select()}>All songs</button>
          <button type="button" aria-pressed={filter === "christmas"} onClick={() => select("christmas")}>Christmas</button>
        </div>
        <span aria-live="polite">{visible.length} songs</span>
      </div>
      <ol style={{ gridTemplateRows: `repeat(${Math.ceil(visible.length / 2)}, auto)` }}>
        {visible.map(song => (
          <li key={song.slug} value={Number(song.track)}>
            <Link to="/songs/$slug" params={{ slug: song.slug }} search={{ filter }}>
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
