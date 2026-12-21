import { useEffect, useRef, useState } from "react";
import { phrasing } from "./lyricPhrases";
import type { Song } from "./types";

export function useLyricCopy(original: Song) {
  const key = "songbook.lyrics.1." + original.slug;
  const [copy, setCopy] = useState<{ song: Song; text: string; revision: number }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const layout = phrasing[original.slug];

  useEffect(() => {
    if (!layout) return;
    let active = true;
    async function restore() {
      try {
        const text = localStorage.getItem(key);
        if (!text) return;
        const { alignLyrics } = await import("./underlay");
        if (active) setCopy({ song: alignLyrics(original, text), text, revision: 1 });
      } catch {
        // A blocked store or a previous layout must never block the published song.
      }
    }
    void restore();
    return () => { active = false; };
  }, [key, layout, original]);

  async function save(text: string) {
    setPending(true);
    try {
      const { alignLyrics } = await import("./underlay");
      const next = text ? { song: alignLyrics(original, text), text, revision: (copy?.revision ?? 0) + 1 } : undefined;
      if (!dialog.current?.open) return;
      try {
        if (text) localStorage.setItem(key, text);
        else localStorage.removeItem(key);
      } catch {
        setError("Browser storage is unavailable. Allow site data to save your lyrics.");
        return;
      }
      dialog.current.close();
      setCopy(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The words didn’t fit this arrangement.");
    } finally {
      setPending(false);
    }
  }
  const action = layout && <button type="button" aria-haspopup="dialog" onClick={() => {
    setError("");
    input.current!.value = copy?.text ?? "";
    dialog.current!.showModal();
  }}>{copy ? "Edit lyrics" : "Add lyrics"}</button>;

  const editor = layout && <dialog className="sb-lyrics" aria-labelledby="sb-lyrics-title" ref={dialog}>
    <form onSubmit={event => { event.preventDefault(); const text = input.current!.value.trim(); if (text) void save(text); else setError("Enter your lyrics first."); }}>
      <h2 id="sb-lyrics-title">{original.title}</h2>
      <p>Paste the sung words in order, without titles, credits or chords. Both sheets use this copy. Only this browser saves it.</p>
      <p className="sb-lyrics-order">{layout.orders[0].map(s => original.sections[s].name).join(" → ")}</p>
      {["christmas-bells", "marys-lullaby"].includes(original.slug) && <p>Use the main melody only. Leave out the optional descant.</p>}
      <label htmlFor="sb-lyrics-text">Lyrics</label>
      <textarea id="sb-lyrics-text" ref={input} required maxLength={8000} rows={9}
        spellCheck={false} autoComplete="off" onChange={() => setError("")} />
      {error && <p role="alert">{error}</p>}
      <div>
        {copy && <button className="sb-lyrics-clear" type="button" disabled={pending} onClick={() => void save("")}>Remove lyrics</button>}
        <button type="button" onClick={() => dialog.current!.close()}>Cancel</button>
        <button type="submit" disabled={pending}>Align chords</button>
      </div>
    </form>
  </dialog>;
  return { song: copy?.song ?? original, revision: copy?.revision ?? 0, action, editor };
}
