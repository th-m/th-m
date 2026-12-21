import { createFileRoute, notFound } from "@tanstack/react-router";
import { songs, songSearch } from "../songs/catalog";
import { SongPage } from "../songs/SongPage";
import "../songs/songbook.css";

export const Route = createFileRoute("/songs/$slug")({
  validateSearch: songSearch,
  loader: ({ params }) => {
    const index = songs.findIndex((song) => song.slug === params.slug);
    if (index < 0) throw notFound();
    return index;
  },
  head: ({ loaderData: index }) => {
    if (index === undefined) return {};
    const song = songs[index];
    return {
      meta: [
        { title: `${song.title} — Songbook — Thomas Valadez` },
        { name: "description", content: `${song.title} in ${song.key}. Guitar chords, lyrics, rhythm, tablature and vocal score.` },
      ],
      links: [{ rel: "canonical", href: `https://th-m.dev/songs/${song.slug}` }],
    };
  },
  component: SongRoute,
});

function SongRoute() {
  const index = Route.useLoaderData();
  return <SongPage key={songs[index].slug} index={index} />;
}
