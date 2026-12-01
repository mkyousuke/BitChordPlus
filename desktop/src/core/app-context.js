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
