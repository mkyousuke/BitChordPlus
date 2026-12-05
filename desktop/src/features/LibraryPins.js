import { normalizePlaylistId } from "./PlaylistFolders.jsx";

const PINNED_STORAGE_KEY = "ytm_bc_v1_lib_pinned";
export const LIBRARY_PINS_EVENT = "bitchord:library-pins-changed";

let syncPushFn = null;

export function registerLibraryPinsSync(pushFn) {
  syncPushFn = typeof pushFn === "function" ? pushFn : null;
}

export function makePinKey(kind, id) {
  const k = String(kind || "").trim().toLowerCase();
  const rawId = String(id || "").trim();
  if (!k || !rawId) return "";
  if (k === "playlist") {
    const clean = normalizePlaylistId(rawId);
    if (!clean) return "";
    if (clean === "FEmusic_liked_videos") return "playlist:LM";
    return `playlist:${clean}`;
  }
  if (k === "artist") {
    const clean = rawId.replace(/^MPLA/, "").trim();
    return clean ? `artist:${clean}` : "";
  }
  if (k === "folder") {
    return `folder:${rawId}`;
  }
  if (k === "album") {
    return `album:${rawId}`;
  }
  return `${k}:${rawId}`;
}

export function getPinnedKeys() {
  try {
    const raw = JSON.parse(localStorage.getItem(PINNED_STORAGE_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (const item of raw) {
      const s = String(item || "").trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function setPinnedKeysLocal(keys, { notify = true, syncRemote = false } = {}) {
  const clean = [];
  const seen = new Set();
  for (const k of Array.isArray(keys) ? keys : []) {
    const s = String(k || "").trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      clean.push(s);
    }
  }
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(clean));
  } catch {}
  if (notify && typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(LIBRARY_PINS_EVENT, { detail: clean }));
    } catch {}
  }
  if (syncRemote && syncPushFn) {
    try {
      syncPushFn(clean);
    } catch {}
  }
  return clean;
}

export function isLibraryPinned(kind, id) {
  const key = makePinKey(kind, id);
  if (!key) return false;
  return getPinnedKeys().includes(key);
}

export function toggleLibraryPin(kind, id) {
  const key = makePinKey(kind, id);
  if (!key) return { pinned: false, keys: getPinnedKeys() };
  const current = getPinnedKeys();
  const exists = current.includes(key);
  const next = exists ? current.filter((k) => k !== key) : [key, ...current];
  setPinnedKeysLocal(next, { notify: true, syncRemote: true });
  return { pinned: !exists, keys: next };
}
