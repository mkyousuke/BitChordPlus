import { loadFirebaseAuth, withFirebaseAuthUrl } from "./FirebaseAuth.js";
import { getPinnedKeys, registerLibraryPinsSync, setPinnedKeysLocal } from "./LibraryPins.js";

/*
 * Real-time bidirectional Library Sync over Firebase RTDB (`rooms/<room>/library_sync`).
 *
 * - Always on as soon as a Firebase URL + Room Code are configured (no manual button).
 * - One persistent SSE stream (no polling) + proactive token refresh, online/visibility recovery.
 * - Quota-friendly: debounced (1.2 s) single multi-path PATCH per flush, diff-only startup push,
 *   15 recent plays max, nothing is written when local state already matches the cloud.
 */

const CONNECT_STORAGE_KEY = "ytm_bc_v1_ytm_connect";
const RECENCY_KEY = "ytm_bc_v1_lib_recency";
const FOLDERS_KEY = "ytm_bc_v1_playlist_folders";
const TOMBSTONES_KEY = "ytm_bc_v1_playlist_folder_tombstones";
const RECENT_PLAYS_KEY = "ytm_bc_v1_fb_recent_plays";
const PINS_UPDATED_KEY = "ytm_bc_v1_lib_pinned_ts";
const LIBRARY_SYNC_EVENT = "bitchord:library-sync-updated";
const FOLDERS_EVENT = "bitchord:playlist-folders-changed";
export const REMOTE_CATALOG_EVENT = "bitchord:remote-catalog-changed";

const FLUSH_DELAY_MS = 1200;
const MAX_RECENT_PLAYS = 15;
const SSE_TOKEN_REFRESH_MS = 50 * 60 * 1000;
const STARTUP_RECENCY_DIFF_LIMIT = 50;

let eventSource = null;
let started = false;
let reconnectTimer = 0;
let tokenRefreshTimer = 0;
let pushTimer = 0;
let resyncTimer = 0;
let reconnectAttempt = 0;
let lastKnownConfigKey = "";
let lastHiddenAt = 0;
let flushing = false;

const pendingRecency = {};
let pendingFoldersDirty = false;
let pendingPinsDirty = false;
let pendingPlaysDirty = false;
let pendingCatalogMutatedAt = 0;

let catalogPrimed = false;
let lastSeenCatalogTs = 0;
const lastPushedPlayAt = new Map();

registerLibraryPinsSync(() => {
  try {
    localStorage.setItem(PINS_UPDATED_KEY, String(Date.now()));
  } catch {}
  pendingPinsDirty = true;
  scheduleFlushPush();
});

function readConnectConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(CONNECT_STORAGE_KEY) || "null");
    if (!raw) return null;
    const url = String(raw.firebaseUrl || "").trim().replace(/\/+$/, "");
    const room = String(raw.roomCode || "").trim().toUpperCase();
    const deviceId = String(raw.deviceId || "pc-bitchord").trim() || "pc-bitchord";
    if (!url.startsWith("http") || !room) return null;
    return { url, room, deviceId };
  } catch {
    return null;
  }
}

function roomBase(cfg) {
  return `${cfg.url}/rooms/${encodeURIComponent(cfg.room)}/library_sync`;
}

export function normalizeSyncId(raw) {
  let clean = String(raw || "").trim();
  if (!clean) return "";
  if (clean.startsWith("artist:")) clean = clean.slice(7);
  else if (clean.startsWith("album:")) clean = clean.slice(6);
  else if (clean.startsWith("playlist:")) clean = clean.slice(9);
  if (clean.startsWith("local:playlist:")) {
    return clean.slice("local:playlist:".length).replace(/^VL/, "");
  }
  if (clean.startsWith("VL")) return clean.slice(2);
  if (clean.startsWith("MPLAUC")) return clean.slice(4);
  return clean;
}

function safeKey(raw) {
  return normalizeSyncId(raw).replace(/[.$#[\]/]/g, "_");
}

function cleanPlaylistIds(list) {
  return Array.isArray(list)
    ? [...new Set(list.map((p) => String(p || "").trim().replace(/^VL/, "")).filter(Boolean))]
    : [];
}

function expandSyncIdAliases(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  const norm = normalizeSyncId(s);
  const out = new Set([s]);
  if (norm) out.add(norm);
  if (norm.startsWith("UC")) {
    out.add(`artist:${norm}`);
    out.add(`MPLA${norm}`);
  } else if (norm.startsWith("MPREb")) {
    out.add(`album:${norm}`);
  } else if (
    norm.startsWith("PL") ||
    norm.startsWith("OLAK") ||
    norm.startsWith("RDCLAK") ||
    norm.startsWith("LM") ||
    norm.startsWith("local:")
  ) {
    out.add(`playlist:${norm}`);
  }
  return [...out];
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function readFolders() {
  const v = readJson(FOLDERS_KEY, []);
  return Array.isArray(v) ? v : [];
}

/** Multi-path PATCH events may arrive as `{ "recency/abc": 1 }` — expand them into nested objects. */
function expandSlashKeys(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!k.includes("/")) {
      out[k] = v;
      continue;
    }
    const parts = k.split("/").filter(Boolean);
    let cur = out;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = v;
  }
  return out;
}

function handleCatalogSignal(ts, by) {
  const remoteTs = Number(ts || 0);
  if (!Number.isFinite(remoteTs) || remoteTs <= 0) return;
  if (!catalogPrimed) {
    catalogPrimed = true;
    lastSeenCatalogTs = Math.max(lastSeenCatalogTs, remoteTs);
    return;
  }
  if (remoteTs <= lastSeenCatalogTs) return;
  lastSeenCatalogTs = remoteTs;
  const cfg = readConnectConfig();
  if (by && cfg && by === cfg.deviceId) return;
  try {
    window.dispatchEvent(new CustomEvent(REMOTE_CATALOG_EVENT, { detail: { at: remoteTs, by } }));
  } catch {}
}

export function mergeRemoteLibraryPayload(rawRemote) {
  const remote = expandSlashKeys(rawRemote);
  if (!remote || typeof remote !== "object") return false;
  let changed = false;

  // 1. Recency timestamps (per-key max, keeping newest ~300 keys)
  if (remote.recency && typeof remote.recency === "object") {
    const next = { ...(readJson(RECENCY_KEY, {}) || {}) };
    let recChanged = false;
    for (const [k, rawTs] of Object.entries(remote.recency)) {
      const ts = Number(rawTs || 0);
      if (!Number.isFinite(ts) || ts <= 0) continue;
      for (const alias of expandSyncIdAliases(k)) {
        if (ts > (Number(next[alias]) || 0)) {
          next[alias] = ts;
          recChanged = true;
        }
      }
    }
    if (recChanged) {
      const keys = Object.keys(next);
      if (keys.length > 320) {
        keys.sort((a, b) => (Number(next[a]) || 0) - (Number(next[b]) || 0));
        for (const old of keys.slice(0, keys.length - 280)) delete next[old];
      }
      writeJson(RECENCY_KEY, next);
      changed = true;
    }
  }

  // 2. Playlist folders (LWW by updatedAt, honoring tombstones)
  if (remote.folders && typeof remote.folders === "object") {
    const tombstones = readJson(TOMBSTONES_KEY, {}) || {};
    const byId = new Map();
    for (const f of readFolders()) {
      if (f && typeof f.id === "string") byId.set(f.id, f);
    }
    let foldersChanged = false;
    let tombsChanged = false;
    for (const [fidKey, rf] of Object.entries(remote.folders)) {
      if (!fidKey || !rf || typeof rf !== "object") continue;
      const fid = String(rf.id || fidKey);
      const rUpdated = Number(rf.updatedAt || 0);
      const localDeletedAt = Number(tombstones[fid] || 0);
      if (rf.deleted) {
        if (rUpdated > localDeletedAt) {
          tombstones[fid] = rUpdated;
          tombsChanged = true;
          if (byId.has(fid)) {
            const ex = byId.get(fid);
            if (Number(ex?.updatedAt || ex?.createdAt || 0) <= rUpdated) {
              byId.delete(fid);
              foldersChanged = true;
            }
          }
        }
        continue;
      }
      if (localDeletedAt > 0 && localDeletedAt >= rUpdated) continue;
      const existing = byId.get(fid);
      const lUpdated = Number(existing?.updatedAt || existing?.createdAt || 0);
      const nextIds = cleanPlaylistIds(rf.playlistIds);
      const nextName = String(rf.name || existing?.name || "Dossier").trim() || "Dossier";
      const nextColor = String(rf.color || existing?.color || "#ff0033");
      const differs =
        !existing ||
        existing.name !== nextName ||
        (existing.color || "#ff0033") !== nextColor ||
        JSON.stringify(cleanPlaylistIds(existing.playlistIds)) !== JSON.stringify(nextIds);
      if (!existing || rUpdated > lUpdated || (rUpdated === lUpdated && differs)) {
        if (!differs && existing && rUpdated <= lUpdated) continue;
        byId.set(fid, {
          id: fid,
          name: nextName,
          color: nextColor,
          playlistIds: nextIds,
          createdAt: Number(existing?.createdAt || rUpdated || Date.now()),
          updatedAt: rUpdated || Date.now(),
        });
        foldersChanged = true;
      }
    }
    if (tombsChanged) writeJson(TOMBSTONES_KEY, tombstones);
    if (foldersChanged) {
      writeJson(FOLDERS_KEY, [...byId.values()]);
      changed = true;
      try {
        window.dispatchEvent(new CustomEvent(FOLDERS_EVENT));
      } catch {}
    }
  }

  // 3. Recent plays (live recency updates from other devices)
  const remotePlays = Array.isArray(remote.recentPlays)
    ? remote.recentPlays
    : remote.recentPlays && typeof remote.recentPlays === "object"
      ? Object.values(remote.recentPlays)
      : null;
  if (remotePlays && remotePlays.length > 0) {
    const localPlays = Array.isArray(readJson(RECENT_PLAYS_KEY, [])) ? readJson(RECENT_PLAYS_KEY, []) : [];
    const seen = new Set(localPlays.map((p) => `${p.videoId}_${Math.floor((p.playedAt || 0) / 30000)}`));
    const curRecency = readJson(RECENCY_KEY, {}) || {};
    let recUpdated = false;
    let playsAdded = false;
    const mergedPlays = [...localPlays];
    for (const p of remotePlays) {
      if (!p || !p.videoId) continue;
      const ts = Number(p.playedAt || 0);
      const bucket = `${p.videoId}_${Math.floor(ts / 30000)}`;
      if (!seen.has(bucket)) {
        seen.add(bucket);
        mergedPlays.push(p);
        playsAdded = true;
      }
      for (const refId of [p.albumId, p.artistId, p.playlistId].filter(Boolean)) {
        for (const alias of expandSyncIdAliases(refId)) {
          if (ts > (Number(curRecency[alias]) || 0)) {
            curRecency[alias] = ts;
            recUpdated = true;
          }
        }
      }
    }
    if (playsAdded) {
      mergedPlays.sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0));
      writeJson(RECENT_PLAYS_KEY, mergedPlays.slice(0, MAX_RECENT_PLAYS));
    }
    if (recUpdated) {
      writeJson(RECENCY_KEY, curRecency);
      changed = true;
    }
  }

  // 4. Pinned library items (LWW by updatedAt)
  if (remote.pinned && typeof remote.pinned === "object") {
    const rawKeys = Array.isArray(remote.pinned)
      ? remote.pinned
      : Array.isArray(remote.pinned.keys)
        ? remote.pinned.keys
        : remote.pinned.keys && typeof remote.pinned.keys === "object"
          ? Object.values(remote.pinned.keys)
          : null;
    const rUpdated = Array.isArray(remote.pinned) ? 0 : Number(remote.pinned.updatedAt || 0);
    const lUpdated = Number(localStorage.getItem(PINS_UPDATED_KEY) || 0);
    if (rawKeys && (rUpdated > lUpdated || lUpdated === 0)) {
      if (JSON.stringify(rawKeys) !== JSON.stringify(getPinnedKeys())) {
        setPinnedKeysLocal(rawKeys, { notify: true, syncRemote: false });
        changed = true;
      }
      if (rUpdated > 0) {
        try {
          localStorage.setItem(PINS_UPDATED_KEY, String(rUpdated));
        } catch {}
      }
    }
  }

  // 5. Cross-device YouTube Music catalog mutation signal (likes / playlists / saved albums)
  if (remote.catalogUpdatedAt) {
    handleCatalogSignal(remote.catalogUpdatedAt, String(remote.catalogBy || ""));
  }

  if (changed) {
    try {
      window.dispatchEvent(new CustomEvent(LIBRARY_SYNC_EVENT));
    } catch {}
  }
  return changed;
}

/** After reading the cloud copy, queue only what is strictly newer locally (0 writes when in sync). */
function queueLocalDiffs(rawRemote) {
  const remote = expandSlashKeys(rawRemote) || {};
  const remoteFolders = remote.folders && typeof remote.folders === "object" ? remote.folders : {};
  let queued = false;

  for (const f of readFolders()) {
    if (!f?.id) continue;
    const r = remoteFolders[f.id];
    const lTs = Number(f.updatedAt || f.createdAt || 0);
    if (!r || (!r.deleted && lTs > Number(r.updatedAt || 0))) {
      pendingFoldersDirty = true;
      break;
    }
    if (
      !r.deleted &&
      JSON.stringify(cleanPlaylistIds(r.playlistIds)) !== JSON.stringify(cleanPlaylistIds(f.playlistIds)) &&
      lTs >= Number(r.updatedAt || 0)
    ) {
      pendingFoldersDirty = true;
      break;
    }
  }
  if (!pendingFoldersDirty) {
    const tombs = readJson(TOMBSTONES_KEY, {}) || {};
    for (const [fid, ts] of Object.entries(tombs)) {
      const r = remoteFolders[fid];
      if (r && !r.deleted && Number(ts) > Number(r.updatedAt || 0)) {
        pendingFoldersDirty = true;
        break;
      }
    }
  }
  if (pendingFoldersDirty) queued = true;

  const lPins = Number(localStorage.getItem(PINS_UPDATED_KEY) || 0);
  const rPins = Number(remote?.pinned?.updatedAt || 0);
  const rPinKeys = Array.isArray(remote?.pinned?.keys) ? remote.pinned.keys : [];
  if (lPins > rPins && JSON.stringify(rPinKeys) !== JSON.stringify(getPinnedKeys())) {
    pendingPinsDirty = true;
    queued = true;
  }

  const remoteRec = remote.recency && typeof remote.recency === "object" ? remote.recency : {};
  const bestLocal = {};
  for (const [k, v] of Object.entries(readJson(RECENCY_KEY, {}) || {})) {
    const sk = safeKey(k);
    const ts = Number(v) || 0;
    if (sk && ts > (bestLocal[sk] || 0)) bestLocal[sk] = ts;
  }
  const top = Object.entries(bestLocal)
    .sort((a, b) => b[1] - a[1])
    .slice(0, STARTUP_RECENCY_DIFF_LIMIT);
  for (const [sk, ts] of top) {
    if (ts > (Number(remoteRec[sk]) || 0) + 1000) {
      pendingRecency[sk] = Math.max(pendingRecency[sk] || 0, ts);
      queued = true;
    }
  }

  if (queued) scheduleFlushPush();
}

function buildFolderPayloadMap() {
  const folderMap = {};
  for (const f of readFolders()) {
    if (!f?.id) continue;
    folderMap[safeFolderKey(f.id)] = {
      id: f.id,
      name: f.name,
      color: f.color || "#ff0033",
      playlistIds: cleanPlaylistIds(f.playlistIds),
      updatedAt: Number(f.updatedAt || f.createdAt || Date.now()),
      deleted: false,
    };
  }
  const tombstones = readJson(TOMBSTONES_KEY, {}) || {};
  for (const [fid, deletedAt] of Object.entries(tombstones)) {
    const k = safeFolderKey(fid);
    if (!folderMap[k] && Number(deletedAt) > 0) {
      folderMap[k] = { id: fid, name: "", color: "#ff0033", playlistIds: [], updatedAt: Number(deletedAt), deleted: true };
    }
  }
  return folderMap;
}

function safeFolderKey(fid) {
  return String(fid || "").replace(/[.$#[\]/]/g, "_");
}

function scheduleFlushPush() {
  if (typeof window === "undefined") return;
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => {
    pushTimer = 0;
    flushPush();
  }, FLUSH_DELAY_MS);
}

async function flushPush() {
  const cfg = readConnectConfig();
  if (!cfg) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return; // flushed on "online"
  if (flushing) {
    scheduleFlushPush();
    return;
  }

  const recCopy = { ...pendingRecency };
  const doFolders = pendingFoldersDirty;
  const doPins = pendingPinsDirty;
  const doPlays = pendingPlaysDirty;
  const catalogAt = pendingCatalogMutatedAt;
  if (!Object.keys(recCopy).length && !doFolders && !doPins && !doPlays && !catalogAt) return;

  for (const k of Object.keys(recCopy)) delete pendingRecency[k];
  pendingFoldersDirty = false;
  pendingPinsDirty = false;
  pendingPlaysDirty = false;
  pendingCatalogMutatedAt = 0;

  // ONE multi-location PATCH per flush (recency keys, folders, pins, plays & catalog signal).
  const patch = {};
  for (const [k, v] of Object.entries(recCopy)) patch[`recency/${k}`] = v;
  if (doFolders) {
    for (const [k, v] of Object.entries(buildFolderPayloadMap())) patch[`folders/${k}`] = v;
  }
  if (doPins) {
    patch.pinned = {
      keys: getPinnedKeys(),
      updatedAt: Number(localStorage.getItem(PINS_UPDATED_KEY) || Date.now()),
    };
  }
  if (doPlays) {
    const plays = Array.isArray(readJson(RECENT_PLAYS_KEY, [])) ? readJson(RECENT_PLAYS_KEY, []) : [];
    patch.recentPlays = plays.slice(0, MAX_RECENT_PLAYS);
  }
  if (catalogAt) {
    patch.catalogUpdatedAt = catalogAt;
    patch.catalogBy = cfg.deviceId;
    lastSeenCatalogTs = Math.max(lastSeenCatalogTs, catalogAt);
  }
  patch.updatedAt = Date.now();

  flushing = true;
  let ok = false;
  try {
    const res = await fetch(await withFirebaseAuthUrl(`${roomBase(cfg)}.json`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    ok = res.ok;
  } catch {
    ok = false;
  } finally {
    flushing = false;
  }

  if (!ok) {
    // Restore dirty state; retried on next change / reconnect (no tight retry loop to protect quota).
    for (const [k, v] of Object.entries(recCopy)) pendingRecency[k] = Math.max(pendingRecency[k] || 0, v);
    pendingFoldersDirty = pendingFoldersDirty || doFolders;
    pendingPinsDirty = pendingPinsDirty || doPins;
    pendingPlaysDirty = pendingPlaysDirty || doPlays;
    if (catalogAt && !pendingCatalogMutatedAt) pendingCatalogMutatedAt = catalogAt;
  }
}

export function pushLibraryRecency(ids) {
  const list = Array.isArray(ids) ? ids : [ids];
  const now = Date.now();
  let added = false;
  for (const raw of list) {
    const sk = safeKey(raw);
    if (!sk) continue;
    pendingRecency[sk] = now;
    added = true;
  }
  if (added) scheduleFlushPush();
}

export function pushPlaylistFolders() {
  pendingFoldersDirty = true;
  scheduleFlushPush();
}

/** Call after any successful YouTube Music library mutation so other devices refresh instantly. */
export function notifyLibraryCatalogMutated() {
  pendingCatalogMutatedAt = Date.now();
  scheduleFlushPush();
}

export function stampLibraryPlayRecency(track, contextPlaylistId = "") {
  if (!track?.id) return;
  const now = Date.now();
  const next = { ...(readJson(RECENCY_KEY, {}) || {}) };
  const ids = [];
  const stamp = (rawId) => {
    const clean = normalizeSyncId(rawId || "");
    if (!clean) return;
    ids.push(clean);
    for (const alias of expandSyncIdAliases(clean)) {
      next[alias] = Math.max(now, Number(next[alias]) || 0);
    }
  };
  for (const a of track.artists || []) stamp(a?.id);
  if (track.album?.id) stamp(track.album.id);
  stamp(contextPlaylistId);
  if (ids.length === 0) return;
  const keys = Object.keys(next);
  if (keys.length > 320) {
    keys.sort((a, b) => (Number(next[a]) || 0) - (Number(next[b]) || 0));
    for (const old of keys.slice(0, keys.length - 280)) delete next[old];
  }
  writeJson(RECENCY_KEY, next);
  pushLibraryRecency(ids);
  try {
    window.dispatchEvent(new CustomEvent(LIBRARY_SYNC_EVENT));
  } catch {}
}

export function pushRecentPlay(track, contextPlaylistId = "") {
  if (!track?.id) return;
  const now = Date.now();
  const vid = String(track.id);
  if (now - (lastPushedPlayAt.get(vid) || 0) < 45_000) return;
  lastPushedPlayAt.set(vid, now);
  if (lastPushedPlayAt.size > 60) lastPushedPlayAt.delete(lastPushedPlayAt.keys().next().value);

  const playEntry = {
    videoId: vid,
    title: String(track.title || ""),
    artist: Array.isArray(track.artists) ? track.artists.map((a) => a.name).filter(Boolean).join(", ") : "",
    artistId: normalizeSyncId(track.artists?.[0]?.id || ""),
    albumId: normalizeSyncId(track.album?.id || ""),
    playlistId: normalizeSyncId(contextPlaylistId || ""),
    playedAt: now,
    deviceId: readConnectConfig()?.deviceId || "pc-bitchord",
  };
  const localPlays = Array.isArray(readJson(RECENT_PLAYS_KEY, [])) ? readJson(RECENT_PLAYS_KEY, []) : [];
  writeJson(RECENT_PLAYS_KEY, [playEntry, ...localPlays].slice(0, MAX_RECENT_PLAYS));
  pendingPlaysDirty = true;
  scheduleFlushPush();
}

/** One-shot pull + merge (+ diff-only push). Safe to call manually; not used on a timer. */
export async function syncFirebaseLibraryNow({ pushLocalDiffs = true } = {}) {
  const cfg = readConnectConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(await withFirebaseAuthUrl(`${roomBase(cfg)}.json`));
    if (!res.ok) return false;
    const remote = (await res.json().catch(() => null)) || {};
    mergeRemoteLibraryPayload(remote);
    if (pushLocalDiffs) queueLocalDiffs(remote);
    return true;
  } catch {
    return false;
  }
}

function scheduleResync() {
  if (resyncTimer) window.clearTimeout(resyncTimer);
  resyncTimer = window.setTimeout(() => {
    resyncTimer = 0;
    syncFirebaseLibraryNow({ pushLocalDiffs: false });
  }, 1500);
}

function handleSsePayload(path, data) {
  if (path === "/") {
    if (data && typeof data === "object") {
      mergeRemoteLibraryPayload(data);
      return true;
    }
    return false;
  }
  if (path === "/folders") {
    if (data && typeof data === "object") mergeRemoteLibraryPayload({ folders: data });
    return false;
  }
  if (path.startsWith("/folders/")) {
    const rest = path.slice("/folders/".length).replace(/\/+$/, "");
    const fid = decodeURIComponent(rest.split("/")[0] || "");
    if (!fid) return false;
    if (!rest.includes("/")) {
      if (data === null) {
        mergeRemoteLibraryPayload({ folders: { [fid]: { id: fid, deleted: true, updatedAt: Date.now() } } });
      } else if (typeof data === "object") {
        mergeRemoteLibraryPayload({ folders: { [fid]: { ...data, id: data.id || fid } } });
      }
    } else {
      scheduleResync();
    }
    return false;
  }
  if (path === "/recency") {
    if (data && typeof data === "object") mergeRemoteLibraryPayload({ recency: data });
    return false;
  }
  if (path.startsWith("/recency/")) {
    const rKey = decodeURIComponent(path.slice("/recency/".length).replace(/\/+$/, ""));
    if (rKey && typeof data === "number" && data > 0) mergeRemoteLibraryPayload({ recency: { [rKey]: data } });
    return false;
  }
  if (path === "/pinned") {
    if (data) mergeRemoteLibraryPayload({ pinned: data });
    return false;
  }
  if (path.startsWith("/pinned/")) {
    scheduleResync();
    return false;
  }
  if (path === "/recentPlays") {
    if (data) mergeRemoteLibraryPayload({ recentPlays: data });
    return false;
  }
  if (path === "/catalogUpdatedAt") {
    handleCatalogSignal(data, "");
    return false;
  }
  return false;
}

async function openSseStream() {
  closeSseStream();
  const cfg = readConnectConfig();
  if (!started || !cfg) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  try {
    const url = await withFirebaseAuthUrl(`${roomBase(cfg)}.json`);
    if (!started) return;
    const es = new EventSource(url);
    eventSource = es;
    let firstSnapshot = true;

    const handleEvent = (ev) => {
      try {
        const msg = JSON.parse(ev.data || "null");
        if (!msg || typeof msg !== "object") return;
        const path = String(msg.path || "/");
        const data = msg.data;
        const isRoot = handleSsePayload(path, data);
        // First full snapshot after (re)connect: push only what is newer locally.
        if (firstSnapshot && ev.type === "put" && path === "/") {
          firstSnapshot = false;
          catalogPrimed = true;
          if (!isRoot && data && typeof data === "object") mergeRemoteLibraryPayload(data);
          queueLocalDiffs(data || {});
        }
        reconnectAttempt = 0;
      } catch {}
    };

    const handleAuthExpired = () => {
      closeSseStream();
      if (started) reconnectTimer = window.setTimeout(openSseStream, 800);
    };

    es.addEventListener("put", handleEvent);
    es.addEventListener("patch", handleEvent);
    es.addEventListener("auth_revoked", handleAuthExpired);
    es.addEventListener("cancel", handleAuthExpired);
    es.onerror = () => {
      if (es.readyState !== 2) return; // EventSource auto-retries while CONNECTING
      closeSseStream();
      if (!started) return;
      reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
      const delay = Math.min(30_000, 1500 * Math.pow(2, reconnectAttempt));
      reconnectTimer = window.setTimeout(openSseStream, delay);
    };

    // Firebase ID tokens expire after 1 h: reopen the stream with a fresh token beforehand.
    tokenRefreshTimer = window.setTimeout(() => {
      if (started) openSseStream();
    }, SSE_TOKEN_REFRESH_MS);
  } catch {
    if (started) reconnectTimer = window.setTimeout(openSseStream, 5000);
  }
}

function closeSseStream() {
  if (reconnectTimer) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = 0;
  }
  if (tokenRefreshTimer) {
    window.clearTimeout(tokenRefreshTimer);
    tokenRefreshTimer = 0;
  }
  if (eventSource) {
    try {
      eventSource.close();
    } catch {}
    eventSource = null;
  }
}

function sseIsHealthy() {
  return !!eventSource && eventSource.readyState !== 2;
}

export function startFirebaseLibrarySync() {
  const cfg = readConnectConfig();
  const cfgKey = cfg ? `${cfg.url}|${cfg.room}` : "";
  if (started && cfgKey === lastKnownConfigKey && sseIsHealthy()) return;
  stopFirebaseLibrarySync();
  if (!cfg) return;
  started = true;
  lastKnownConfigKey = cfgKey;
  openSseStream();
}

export function stopFirebaseLibrarySync() {
  started = false;
  lastKnownConfigKey = "";
  if (resyncTimer) {
    window.clearTimeout(resyncTimer);
    resyncTimer = 0;
  }
  closeSseStream();
}

function authIdentity() {
  const a = loadFirebaseAuth();
  return `${a.apiKey}|${a.email}|${Boolean(a.idToken || a.refreshToken)}`;
}
let lastAuthIdentity = typeof window !== "undefined" ? authIdentity() : "";

function restartIfConfigChanged() {
  const cfg = readConnectConfig();
  const cfgKey = cfg ? `${cfg.url}|${cfg.room}` : "";
  if (cfgKey !== lastKnownConfigKey || !sseIsHealthy()) {
    stopFirebaseLibrarySync();
    startFirebaseLibrarySync();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("ytm:connect-config-changed", restartIfConfigChanged);
  window.addEventListener("ytm:firebase-auth-changed", () => {
    // Token refreshes also fire this event: only reopen when the account changed
    // (sign in / sign out) so a refresh never causes a reconnect storm.
    const identity = authIdentity();
    if (identity === lastAuthIdentity && started) return;
    lastAuthIdentity = identity;
    stopFirebaseLibrarySync();
    startFirebaseLibrarySync();
  });
  window.addEventListener("storage", (ev) => {
    if (ev.key === CONNECT_STORAGE_KEY) restartIfConfigChanged();
  });
  window.addEventListener("online", () => {
    if (!readConnectConfig()) return;
    if (!sseIsHealthy()) {
      stopFirebaseLibrarySync();
      startFirebaseLibrarySync();
    }
    scheduleFlushPush();
  });
  window.addEventListener("offline", () => {
    if (started) closeSseStream();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      lastHiddenAt = Date.now();
      return;
    }
    if (!readConnectConfig()) return;
    if (!sseIsHealthy() && !reconnectTimer) {
      stopFirebaseLibrarySync();
      startFirebaseLibrarySync();
    }
  });
}
