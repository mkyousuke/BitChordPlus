import { createContext, useContext } from "react";

export const AppContext = createContext(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp doit être utilisé dans AppProvider");
  }
  return ctx;
}

export function formatTime(sec) {
  const total = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

export function resizeThumbUrl(url, size = 544) {
  if (!url) return "";
  if (url.includes("googleusercontent.com") || url.includes("ggpht.com")) {
    return url
      .replace(/=w\d+-h\d+[^&?]*/i, `=w${size}-h${size}-l90-rj`)
      .replace(/=s\d+[^&?]*/i, `=s${size}-c-k-c0x00ffffff-no-rj`);
  }
  return url;
}

export function pickThumb(thumbs, size = 544) {
  if (!Array.isArray(thumbs) || thumbs.length === 0) return "";
  const sorted = [...thumbs].sort((a, b) => (a.width || 0) - (b.width || 0));
  const hit = sorted.find((t) => (t.width || 0) >= size) || sorted[sorted.length - 1];
  return resizeThumbUrl(hit?.url || "", size);
}

export function artProxy(url) {
  if (!url) return "";
  return url.startsWith("/") || url.startsWith("data:") || url.startsWith("blob:")
    ? url
    : `/api/art?url=${encodeURIComponent(url)}`;
}

const ARTIST_SEPARATOR_RE = /^(?:[•,&/+×x]|et|and|feat\.?|ft\.?|featuring|avec|with)$/i;

export function cleanArtistName(raw) {
  return String(raw || "")
    .replace(/^[\s,•&/+]+|[\s,•&/+]+$/g, "")
    .trim();
}

export function isArtistSeparatorName(raw) {
  const clean = cleanArtistName(raw);
  return !clean || ARTIST_SEPARATOR_RE.test(clean);
}

export function filterValidArtists(artists) {
  if (!Array.isArray(artists)) return [];
  const seen = new Set();
  const out = [];
  for (const item of artists) {
    const name = cleanArtistName(item?.name);
    if (!name || isArtistSeparatorName(name)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, name });
  }
  return out;
}

export function formatArtists(artists, fallback = "") {
  const list = filterValidArtists(artists);
  if (list.length === 0) return fallback;
  return list.map((a) => a.name).join(" & ");
}

/**
 * Normalizes a Firebase RTDB collection that can be either a dense JS array
 * or a sparse numeric-keyed object (`{"0": {...}, "1": {...}}`).
 */
export function normalizeFirebaseArray(raw) {
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === "object");
  if (raw && typeof raw === "object") {
    return Object.keys(raw)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => raw[k])
      .filter((item) => item && typeof item === "object");
  }
  return [];
}

/**
 * Opens an artist page directly when `artist.id` is available, or resolves the
 * artist browseId via `/api/search` as fallback (e.g. Connect mirrored tracks).
 */
export async function resolveAndOpenArtist({ artist, openTarget, apiFetch, showToast }) {
  if (!artist || !openTarget) return;
  if (artist.id) {
    openTarget({ kind: "artist", id: artist.id });
    return;
  }
  const name = cleanArtistName(artist.name);
  if (!name || name === "YouTube Music" || name === "BitChord+" || !apiFetch) return;
  try {
    const res = await apiFetch(`/api/search?q=${encodeURIComponent(name)}`);
    const hit = res?.artists?.[0];
    const id = hit?.target?.id || res?.tracks?.[0]?.artists?.[0]?.id;
    if (id) openTarget({ kind: "artist", id });
    else showToast?.("Artiste introuvable");
  } catch {}
}

/**
 * Opens an album/single page directly when `track.album.id` is available, or
 * resolves the album browseId via `/api/search` as fallback.
 */
export async function resolveAndOpenAlbum({ track, openTarget, apiFetch, showToast }) {
  if (!track || !openTarget) return;
  if (track.album?.id) {
    openTarget({ kind: "album", id: track.album.id });
    return;
  }
  const firstArtist = filterValidArtists(track.artists)[0]?.name || "";
  const q = [track.album?.name || track.title, firstArtist].filter(Boolean).join(" ");
  if (!q || !apiFetch) return;
  try {
    const res = await apiFetch(`/api/search?q=${encodeURIComponent(q)}`);
    const trackHit =
      res?.tracks?.find((t) => t.id === track.id && t.album?.id) ||
      res?.tracks?.find((t) => t.album?.id);
    const albId = trackHit?.album?.id || res?.albums?.[0]?.target?.id;
    if (albId) openTarget({ kind: "album", id: albId });
    else showToast?.("Album introuvable pour ce titre");
  } catch {}
}
