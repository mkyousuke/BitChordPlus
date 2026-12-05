import { withFirebaseAuthUrl } from "./FirebaseAuth.js";
import { getPinnedKeys, registerLibraryPinsSync, setPinnedKeysLocal } from "./LibraryPins.js";

const CONNECT_STORAGE_KEY = "ytm_bc_v1_ytm_connect";
const RECENCY_KEY = "ytm_bc_v1_lib_recency";
const FOLDERS_KEY = "ytm_bc_v1_playlist_folders";
const TOMBSTONES_KEY = "ytm_bc_v1_playlist_folder_tombstones";
const RECENT_PLAYS_KEY = "ytm_bc_v1_fb_recent_plays";
const PINS_UPDATED_KEY = "ytm_bc_v1_lib_pinned_ts";
const LIBRARY_SYNC_EVENT = "bitchord:library-sync-updated";
const FOLDERS_EVENT = "bitchord:playlist-folders-changed";

let eventSource = null;
let started = false;
let reconnectTimer = 0;
let pollTimer = 0;
let pushTimer = 0;
let reconnectAttempt = 0;
let lastKnownConfigKey = "";

const pendingRecency = {};
let pendingFoldersDirty = false;
let pendingPinsDirty = false;
let pendingRecentPlays = [];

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
    if (!raw || raw.enabled === false) return null;
    const url = String(raw.firebaseUrl || "").trim().replace(/\/+$/, "");
    const room = String(raw.roomCode || "").trim().toUpperCase();
    const deviceId = String(raw.deviceId || "pc-bitchord").trim() || "pc-bitchord";
    if (!url.startsWith("http") || !room) return null;
    return { url, room, deviceId };
  } catch {
    return null;
  }
}

export function normalizeSyncId(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  if (clean.startsWith("local:playlist:")) {
    return clean.slice("local:playlist:".length).replace(/^VL/, "");
  }
  if (clean.startsWith("VL")) return clean.slice(2);
  if (clean.startsWith("MPLAUC")) return clean.slice(4);
  return clean;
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
  } else if (norm.startsWith("PL") || norm.startsWith("OLAK") || norm.startsWith("RDCLAK") || norm.startsWith("LM") || norm.startsWith("local:")) {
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

export function mergeRemoteLibraryPayload(remote) {
  if (!remote || typeof remote !== "object") return false;
  let changed = false;

  // 1. Merge recency timestamps (per-key max, keeping newest 320 keys)
  if (remote.recency && typeof remote.recency === "object") {
    const cur = readJson(RECENCY_KEY, {}) || {};
    const next = { ...cur };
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

  // 2. Merge playlist folders (LWW by updatedAt, honoring tombstones)
  if (remote.folders && typeof remote.folders === "object") {
    const localFolders = Array.isArray(readJson(FOLDERS_KEY, [])) ? readJson(FOLDERS_KEY, []) : [];
    const tombstones = readJson(TOMBSTONES_KEY, {}) || {};
    const byId = new Map();
    for (const f of localFolders) {
      if (f && typeof f.id === "string") byId.set(f.id, f);
    }
    let foldersChanged = false;
    for (const [fid, rf] of Object.entries(remote.folders)) {
      if (!fid || !rf || typeof rf !== "object") continue;
      const rUpdated = Number(rf.updatedAt || 0);
      const localDeletedAt = Number(tombstones[fid] || 0);
      if (rf.deleted) {
        if (rUpdated > localDeletedAt) {
          tombstones[fid] = rUpdated;
          if (byId.has(fid)) {
            byId.delete(fid);
            foldersChanged = true;
          }
        }
        continue;
      }
      if (localDeletedAt >= rUpdated && localDeletedAt > 0) continue;
      const existing = byId.get(fid);
      const lUpdated = Number(existing?.updatedAt || existing?.createdAt || 0);
      if (!existing || rUpdated > lUpdated) {
        byId.set(fid, {
          id: fid,
          name: String(rf.name || existing?.name || "Dossier").trim() || "Dossier",
          color: String(rf.color || existing?.color || "#ff0033"),
          playlistIds: Array.isArray(rf.playlistIds)
            ? [...new Set(rf.playlistIds.map((p) => String(p || "").replace(/^VL/, "")).filter(Boolean))]
            : [],
          createdAt: Number(existing?.createdAt || rUpdated || Date.now()),
          updatedAt: rUpdated || Date.now(),
        });
        foldersChanged = true;
      }
    }
    if (foldersChanged) {
      writeJson(TOMBSTONES_KEY, tombstones);
      writeJson(FOLDERS_KEY, [...byId.values()]);
      changed = true;
      try {
        window.dispatchEvent(new CustomEvent(FOLDERS_EVENT));
      } catch {}
    }
  }

  // 3. Merge recentPlays (for live recency updates from Android)
  if (Array.isArray(remote.recentPlays) && remote.recentPlays.length > 0) {
    const localPlays = Array.isArray(readJson(RECENT_PLAYS_KEY, [])) ? readJson(RECENT_PLAYS_KEY, []) : [];
    const seen = new Set(localPlays.map((p) => `${p.videoId}_${Math.floor((p.playedAt || 0) / 30000)}`));
    const curRecency = readJson(RECENCY_KEY, {}) || {};
    let recUpdated = false;
    let playsAdded = false;
    const mergedPlays = [...localPlays];
    for (const p of remote.recentPlays) {
      if (!p || !p.videoId) continue;
      const ts = Number(p.playedAt || 0);
      const bucket = `${p.videoId}_${Math.floor(ts / 30000)}`;
      if (!seen.has(bucket)) {
        seen.add(bucket);
        mergedPlays.push(p);
        playsAdded = true;
      }
      const refs = [p.albumId, p.artistId, p.playlistId].filter(Boolean);
      for (const refId of refs) {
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
      writeJson(RECENT_PLAYS_KEY, mergedPlays.slice(0, 40));
    }
    if (recUpdated) {
      writeJson(RECENCY_KEY, curRecency);
      changed = true;
    }
  }

  // 4. Merge pinned library items (LWW by updatedAt)
  if (remote.pinned && typeof remote.pinned === "object") {
    const remoteKeys = Array.isArray(remote.pinned)
      ? remote.pinned
      : Array.isArray(remote.pinned.keys)
        ? remote.pinned.keys
        : null;
    const rUpdated = Array.isArray(remote.pinned) ? 0 : Number(remote.pinned.updatedAt || 0);
    const lUpdated = Number(localStorage.getItem(PINS_UPDATED_KEY) || 0);
    if (remoteKeys && (rUpdated > lUpdated || lUpdated === 0)) {
      const localKeys = getPinnedKeys();
      if (JSON.stringify(remoteKeys) !== JSON.stringify(localKeys)) {
        setPinnedKeysLocal(remoteKeys, { notify: true, syncRemote: false });
        if (rUpdated > 0) {
          try {
            localStorage.setItem(PINS_UPDATED_KEY, String(rUpdated));
          } catch {}
        }
        changed = true;
      }
    }
  }

  if (changed) {
    try {
      window.dispatchEvent(new CustomEvent(LIBRARY_SYNC_EVENT));
    } catch {}
  }
  return changed;
}

async function patchLibrarySync(patchPayload) {
  const cfg = readConnectConfig();
  if (!cfg || !patchPayload || Object.keys(patchPayload).length === 0) return false;
  try {
    const baseUrl = `${cfg.url}/rooms/${encodeURIComponent(cfg.room)}/library_sync.json`;
    const authedUrl = await withFirebaseAuthUrl(baseUrl);
    const res = await fetch(authedUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patchPayload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function scheduleFlushPush() {
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(async () => {
    pushTimer = 0;
    const cfg = readConnectConfig();
    if (!cfg) return;

    const patch = { updatedAt: Date.now() };
    const recKeys = Object.keys(pendingRecency);
    if (recKeys.length > 0) {
      const recCopy = { ...pendingRecency };
      for (const k of recKeys) delete pendingRecency[k];
      for (const [k, v] of Object.entries(recCopy)) {
        await patchRecencyMap({ [k]: v });
      }
    }

    if (pendingFoldersDirty) {
      pendingFoldersDirty = false;
      const localFolders = Array.isArray(readJson(FOLDERS_KEY, [])) ? readJson(FOLDERS_KEY, []) : [];
      const tombstones = readJson(TOMBSTONES_KEY, {}) || {};
      const folderMap = {};
      for (const f of localFolders) {
        if (!f?.id) continue;
        folderMap[f.id] = {
          id: f.id,
          name: f.name,
          color: f.color || "#ff0033",
          playlistIds: Array.isArray(f.playlistIds) ? f.playlistIds : [],
          updatedAt: Number(f.updatedAt || f.createdAt || Date.now()),
          deleted: false,
        };
      }
      for (const [fid, deletedAt] of Object.entries(tombstones)) {
        if (!folderMap[fid] && Number(deletedAt) > 0) {
          folderMap[fid] = {
            id: fid,
            name: "",
            color: "#ff0033",
            playlistIds: [],
            updatedAt: Number(deletedAt),
            deleted: true,
          };
        }
      }
      try {
        const url = await withFirebaseAuthUrl(
          `${cfg.url}/rooms/${encodeURIComponent(cfg.room)}/library_sync/folders.json`,
        );
        await fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(folderMap),
        });
      } catch {}
    }

    if (pendingPinsDirty) {
      pendingPinsDirty = false;
      const pinPayload = {
        keys: getPinnedKeys(),
        updatedAt: Number(localStorage.getItem(PINS_UPDATED_KEY) || Date.now()),
      };
      patch.pinned = pinPayload;
    }

    if (pendingRecentPlays.length > 0) {
      const localPlays = Array.isArray(readJson(RECENT_PLAYS_KEY, [])) ? readJson(RECENT_PLAYS_KEY, []) : [];
      const merged = [...pendingRecentPlays, ...localPlays].slice(0, 40);
      pendingRecentPlays = [];
      writeJson(RECENT_PLAYS_KEY, merged);
      patch.recentPlays = merged;
      await patchLibrarySync(patch);
    } else if (recKeys.length > 0 || pendingFoldersDirty || patch.pinned) {
      await patchLibrarySync(patch);
    }
  }, 350);
}

async function patchRecencyMap(entries) {
  const cfg = readConnectConfig();
  if (!cfg || !entries || Object.keys(entries).length === 0) return;
  try {
    const url = await withFirebaseAuthUrl(
      `${cfg.url}/rooms/${encodeURIComponent(cfg.room)}/library_sync/recency.json`,
    );
    await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entries),
    });
  } catch {}
}

export function pushLibraryRecency(ids) {
  const list = Array.isArray(ids) ? ids : [ids];
  const now = Date.now();
  let added = false;
  for (const raw of list) {
    const clean = normalizeSyncId(raw);
    if (!clean) continue;
    // Firebase keys cannot contain . $ # [ ] /
    const safeKey = clean.replace(/[.$#[\]/]/g, "_");
    pendingRecency[safeKey] = now;
    added = true;
  }
  if (added) scheduleFlushPush();
}

export function pushPlaylistFolders() {
  pendingFoldersDirty = true;
  scheduleFlushPush();
}

export function stampLibraryPlayRecency(track, contextPlaylistId = "") {
  if (!track?.id) return;
  const now = Date.now();
  const cur = readJson(RECENCY_KEY, {}) || {};
  const next = { ...cur };
  const ids = [];

  for (const a of track.artists || []) {
    const aid = normalizeSyncId(a?.id || "");
    if (aid) {
      ids.push(aid);
      for (const alias of expandSyncIdAliases(aid)) {
        next[alias] = Math.max(now, Number(next[alias]) || 0);
      }
    }
  }
  if (track.album?.id) {
    const albid = normalizeSyncId(track.album.id);
    if (albid) {
      ids.push(albid);
      for (const alias of expandSyncIdAliases(albid)) {
        next[alias] = Math.max(now, Number(next[alias]) || 0);
      }
    }
  }
  const cleanPl = normalizeSyncId(contextPlaylistId);
  if (cleanPl) {
    ids.push(cleanPl);
    for (const alias of expandSyncIdAliases(cleanPl)) {
      next[alias] = Math.max(now, Number(next[alias]) || 0);
    }
  }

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
  const playEntry = {
    videoId: String(track.id),
    title: String(track.title || ""),
    artist: Array.isArray(track.artists) ? track.artists.map((a) => a.name).filter(Boolean).join(", ") : "",
    artistId: normalizeSyncId(track.artists?.[0]?.id || ""),
    albumId: normalizeSyncId(track.album?.id || ""),
    playlistId: normalizeSyncId(contextPlaylistId || ""),
    playedAt: now,
    deviceId: readConnectConfig()?.deviceId || "pc-bitchord",
  };
  pendingRecentPlays.push(playEntry);
  const refs = [playEntry.albumId, playEntry.artistId, playEntry.playlistId].filter(Boolean);
  if (refs.length > 0) pushLibraryRecency(refs);
  else scheduleFlushPush();
}

export async function syncFirebaseLibraryNow() {
  const cfg = readConnectConfig();
  if (!cfg) return false;
  try {
    const baseUrl = `${cfg.url}/rooms/${encodeURIComponent(cfg.room)}/library_sync.json`;
    const res = await fetch(await withFirebaseAuthUrl(baseUrl));
    if (!res.ok) return false;
    const remote = await res.json().catch(() => null);
    if (remote) mergeRemoteLibraryPayload(remote);

    // Push local folders & recents initial snapshot so other devices see them
    const localFolders = Array.isArray(readJson(FOLDERS_KEY, [])) ? readJson(FOLDERS_KEY, []) : [];
    const curRecency = readJson(RECENCY_KEY, {}) || {};
    if (localFolders.length > 0 || Object.keys(curRecency).length > 0) {
      pendingFoldersDirty = true;
      for (const [k, v] of Object.entries(curRecency)) {
        const safe = normalizeSyncId(k).replace(/[.$#[\]/]/g, "_");
        if (safe && Number(v) > 0) pendingRecency[safe] = Number(v);
      }
      scheduleFlushPush();
    }
    return true;
  } catch {
    return false;
  }
}

async function openSseStream() {
  closeSseStream();
  const cfg = readConnectConfig();
  if (!started || !cfg) return;
  try {
    const rawUrl = `${cfg.url}/rooms/${encodeURIComponent(cfg.room)}/library_sync.json`;
    const url = await withFirebaseAuthUrl(rawUrl);
    if (!started) return;
    const es = new EventSource(url);
    eventSource = es;

    const handleEvent = (ev) => {
      try {
        const msg = JSON.parse(ev.data || "null");
        if (!msg || typeof msg !== "object") return;
        const path = String(msg.path || "/");
        const data = msg.data;
        if (!data || typeof data !== "object") return;
        if (path === "/") {
          mergeRemoteLibraryPayload(data);
        } else if (path === "/recency") {
          mergeRemoteLibraryPayload({ recency: data });
        } else if (path === "/folders") {
          mergeRemoteLibraryPayload({ folders: data });
        } else if (path === "/recentPlays") {
          mergeRemoteLibraryPayload({ recentPlays: data });
        } else if (path === "/pinned") {
          mergeRemoteLibraryPayload({ pinned: data });
        }
        reconnectAttempt = 0;
      } catch {}
    };

    es.addEventListener("put", handleEvent);
    es.addEventListener("patch", handleEvent);
    es.onerror = () => {
      closeSseStream();
      if (!started) return;
      reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
      const delay = Math.min(30_000, 1500 * Math.pow(2, reconnectAttempt));
      reconnectTimer = window.setTimeout(openSseStream, delay);
    };
  } catch {}
}

function closeSseStream() {
  if (reconnectTimer) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = 0;
  }
  if (eventSource) {
    try {
      eventSource.close();
    } catch {}
    eventSource = null;
  }
}

export function startFirebaseLibrarySync() {
  const cfg = readConnectConfig();
  const cfgKey = cfg ? `${cfg.url}|${cfg.room}` : "";
  if (started && cfgKey === lastKnownConfigKey) return;
  stopFirebaseLibrarySync();
  if (!cfg) return;

  started = true;
  lastKnownConfigKey = cfgKey;
  syncFirebaseLibraryNow();
  openSseStream();
  pollTimer = window.setInterval(syncFirebaseLibraryNow, 30_000);
}

export function stopFirebaseLibrarySync() {
  started = false;
  lastKnownConfigKey = "";
  closeSseStream();
  if (pollTimer) {
    window.clearInterval(pollTimer);
    pollTimer = 0;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("ytm:connect-config-changed", () => {
    stopFirebaseLibrarySync();
    startFirebaseLibrarySync();
  });
  window.addEventListener("ytm:firebase-auth-changed", () => {
    stopFirebaseLibrarySync();
    startFirebaseLibrarySync();
  });
}
