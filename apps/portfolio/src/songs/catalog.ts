import type { Song } from "./types";

const scores = import.meta.glob<Song>("./music/*.ts", { eager: true, import: "default" });
export const songs = Object.values(scores).sort((a, b) => a.slug.localeCompare(b.slug, "en"));

export const trackNumber = (index: number) => String(index + 1).padStart(2, "0");
