import type { Song, SongLabel } from "./types";

const scores = import.meta.glob<Song>("./music/*.ts", { eager: true, import: "default" });
export const trackNumber = (index: number) => String(index + 1).padStart(2, "0");

export const songs = Object.values(scores)
  .sort((a, b) => a.slug.localeCompare(b.slug, "en"))
  .map((song, index) => ({ ...song, track: trackNumber(index) }));

export const christmasSongs = songs.filter(song => song.labels?.includes("christmas"));

export function songSearch(search: Record<string, unknown>): { filter?: SongLabel } {
  return typeof search.filter === "string" && search.filter.toLowerCase() === "christmas"
    ? { filter: "christmas" } : {};
}
