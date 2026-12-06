import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Copy, KeyRound, LogOut, Monitor, RefreshCw, Smartphone, Trash2, X } from "lucide-react";
import { audioEngine } from "../core/audio-pro.js";
import { formatArtists, pickThumb, useApp } from "../core/app-context.js";
import { useI18n } from "../core/i18n.js";
import {
  loadFirebaseAuth,
  signInFirebase,
  signOutFirebase,
  signUpFirebase,
  withCachedFirebaseAuthUrl,
  withFirebaseAuthUrl,
} from "./FirebaseAuth.js";

/** Filled rounded cloud glyph matching mobile BitChord+ Connect (`SfIcons.Cloud`). */
export function MobileCloudIcon({ size = 16, style = undefined, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      style={style}
      className={className}
      aria-hidden="true"
    >
      <path d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
    </svg>
  );
}

const YTM_CONNECT_STORAGE_KEY = "ytm_bc_v1_ytm_connect";
const DEFAULT_FIREBASE_URL = "";
const DEFAULT_ROOM_CODE = "";
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const SERVER_TS_SENTINEL = { ".sv": "timestamp" };
let serverClockOffsetMs = 0;
let serverClockCalibrated = false;
function getServerNow() {
  return Date.now() + serverClockOffsetMs;
}
function updateClockFromFirebase(resolvedVal) {
  const num = Number(resolvedVal);
  if (Number.isFinite(num) && num > 1_000_000_000_000) {
    serverClockOffsetMs = num - Date.now();
    serverClockCalibrated = true;
  }
}
if (typeof window !== "undefined") {
  window.__ytmServerNow = getServerNow;
}

function isMacPlatform() {
  if (typeof navigator === "undefined") return false;
  const plat = String(navigator.platform || "").toLowerCase();
  const ua = String(navigator.userAgent || "").toLowerCase();
  return plat.includes("mac") || ua.includes("macintosh");
}

function getDefaultDeviceName() {
  return isMacPlatform() ? "MacBook" : "PC Bureau";
}

export function generateYtmConnectRoomCode() {
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += ROOM_CODE_ALPHABET.charAt(Math.floor(Math.random() * ROOM_CODE_ALPHABET.length));
  }
  return `BCP-${code}`;
}

function getCanonicalDeviceId() {
  return isMacPlatform() ? "mac-bitchord" : "pc-bitchord";
}

function getOrCreateDeviceId(rawId) {
  const clean = String(rawId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  // Migrate legacy ephemeral `pc_xxxxxxxx` IDs to the deterministic per-OS ID
  // so WebView cache resets never spawn duplicate devices in Connect or Replay.
  if (!clean || /^pc_[a-z0-9]{6,12}$/i.test(clean)) {
    return getCanonicalDeviceId();
  }
  return clean;
}

function syncStatsServerConfig(clean) {
  if (typeof fetch !== "function" || !clean) return;
  fetch("/api/stats/sync-config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      enabled: clean.enabled !== false,
      firebaseUrl: clean.firebaseUrl,
      roomCode: clean.roomCode,
      deviceId: clean.deviceId,
      deviceName: clean.deviceName,
    }),
  }).catch(() => {});
}

function normalizeConfig(raw) {
  const firebaseUrl = String(raw?.firebaseUrl || DEFAULT_FIREBASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const roomCode = String(raw?.roomCode || DEFAULT_ROOM_CODE)
    .toUpperCase()
    .trim();
  const deviceId = getOrCreateDeviceId(raw?.deviceId);
  const deviceName = String(raw?.deviceName || getDefaultDeviceName()).trim() || getDefaultDeviceName();
  const enabled = raw?.enabled !== false;
  const autoConnect = raw?.autoConnect !== false;
  const includeFirebaseUrlInPlayQr = raw?.includeFirebaseUrlInPlayQr !== false;
  return {
    firebaseUrl: firebaseUrl || DEFAULT_FIREBASE_URL,
    roomCode: roomCode || DEFAULT_ROOM_CODE,
    deviceId,
    deviceName,
    enabled,
    autoConnect,
    bidirectional: true,
    includeFirebaseUrlInPlayQr,
  };
}

export function loadYtmConnectConfig() {
  try {
    const raw = localStorage.getItem(YTM_CONNECT_STORAGE_KEY);
    if (!raw) {
      const fresh = normalizeConfig({});
      saveYtmConnectConfig(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    const clean = normalizeConfig(parsed);
    if (!parsed?.deviceId || parsed.deviceId !== clean.deviceId) {
      saveYtmConnectConfig(clean);
    }
    return clean;
  } catch {
    return normalizeConfig({});
  }
}

export function saveYtmConnectConfig(config, syncToStatsServer = false) {
  const clean = normalizeConfig(config);
  try {
    localStorage.setItem(YTM_CONNECT_STORAGE_KEY, JSON.stringify(clean));
  } catch {}
  if (syncToStatsServer) syncStatsServerConfig(clean);
  return clean;
}

function extractPublicArtworkUrl(track) {
  if (!track) return "";
  let raw = pickThumb(track.thumbs, 544);
  if (raw && raw.startsWith("/api/art?")) {
    try {
      const qs = new URLSearchParams(raw.split("?")[1] || "");
      raw = qs.get("url") || "";
    } catch {
      raw = "";
    }
  }
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (track.id) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(track.id)}/hqdefault.jpg`;
  }
  return "";
}

function toConnectQueueArray(raw) {
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === "object");
  if (raw && typeof raw === "object") {
    return Object.keys(raw)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => raw[k])
      .filter((item) => item && typeof item === "object");
  }
  return [];
}

function normalizeTrackShape(track, fallbackId = "", fallbackPayload = null) {
  const id = String(track?.id || fallbackId || "").trim();
  if (!id) return null;
  const payload = fallbackPayload && typeof fallbackPayload === "object" ? fallbackPayload : {};
  const rawArtists = Array.isArray(track?.artists)
    ? track.artists.filter((a) => a && a.name)
    : [];
  const fallbackArtistName = String(payload.artist || "").trim();
  const fallbackArtistId = String(payload.artistId || track?.artistId || "").trim() || null;
  const artists =
    rawArtists.length > 0
      ? rawArtists.map((a, idx) => (idx === 0 && !a.id && fallbackArtistId ? { ...a, id: fallbackArtistId } : a))
      : [{ name: fallbackArtistName || "YouTube Music", id: fallbackArtistId }];

  const rawThumbs = Array.isArray(track?.thumbs) ? track.thumbs.filter((t) => t?.url) : [];
  const fallbackArt = String(payload.artwork || "").trim();
  const thumbs =
    rawThumbs.length > 0
      ? rawThumbs
      : [
          {
            url: fallbackArt || `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`,
            width: 544,
            height: 544,
          },
        ];

  const albumName = track?.album?.name || payload.album || "";
  const albumId = track?.album?.id || payload.albumId || track?.albumId || null;
  return {
    ...track,
    id,
    title: track?.title || String(payload.title || "").trim() || `Titre (${id})`,
    artists,
    album: albumName || albumId ? (typeof track?.album === "object" && track.album ? { ...track.album, name: albumName || track.album.name, id: albumId } : { name: albumName || "", id: albumId }) : null,
    thumbs,
    duration: Number(track?.duration || payload.duration || 0),
  };
}

const MAX_CONNECT_QUEUE = 100;

function serializeQueueForConnect(rawQueue, rawIndex) {
  const list = Array.isArray(rawQueue) ? rawQueue : [];
  const total = list.length;
  if (total === 0) return { queue: [], queueIndex: 0, queueOffset: 0 };
  const idx = Math.max(0, Math.min(total - 1, Number(rawIndex) || 0));
  let start = 0;
  let end = total;
  if (total > MAX_CONNECT_QUEUE) {
    start = Math.max(0, Math.min(total - MAX_CONNECT_QUEUE, idx - Math.floor(MAX_CONNECT_QUEUE / 3)));
    end = start + MAX_CONNECT_QUEUE;
  }
  const slice = list.slice(start, end).map((t) => ({
    id: String(t?.id || ""),
    title: String(t?.title || "YouTube Music"),
    artist: formatArtists(t?.artists, "YouTube Music"),
    artistId: t?.artists?.[0]?.id || "",
    album: t?.album?.name || "",
    albumId: t?.album?.id || "",
    artwork: extractPublicArtworkUrl(t),
    duration: Math.max(0, Math.round(Number(t?.duration || 0))),
  }));
  return {
    queue: slice,
    queueIndex: Math.max(0, Math.min(Math.max(0, slice.length - 1), idx - start)),
    queueOffset: start,
  };
}

export function YTMConnectButton() {
  const app = useApp();
  const appRef = useRef(app);
  appRef.current = app;

  const [config, setConfig] = useState(() => loadYtmConnectConfig());
  const [status, setStatus] = useState(() => (loadYtmConnectConfig().enabled ? "connecting" : "offline"));
  const [open, setOpen] = useState(false);

  const [reconnectSeq, setReconnectSeq] = useState(0);
  const [connectAuthError, setConnectAuthError] = useState("");
  const [peerPcs, setPeerPcs] = useState([]);

  useEffect(() => {
    const onCfg = (ev) => {
      const next = ev?.detail || loadYtmConnectConfig();
      setConfig(next);
      setConnectAuthError("");
      setReconnectSeq((n) => n + 1);
    };
    const onFbAuthGlobal = () => {
      setConfig(loadYtmConnectConfig());
      setConnectAuthError("");
      setReconnectSeq((n) => n + 1);
    };
    window.addEventListener("ytm:connect-config-changed", onCfg);
    window.addEventListener("ytm:firebase-auth-changed", onFbAuthGlobal);
    return () => {
      window.removeEventListener("ytm:connect-config-changed", onCfg);
      window.removeEventListener("ytm:firebase-auth-changed", onFbAuthGlobal);
    };
  }, []);

  const [pos, setPos] = useState({ left: 16, bottom: 86 });
  const btnRef = useRef(null);
  const popoverRef = useRef(null);

  const lastCmdIdRef = useRef(null);
  const lastStatePushAtRef = useRef(0);
  const lastStateSigRef = useRef("");
  const lastPublishedPosRef = useRef(0);
  const lastQueueOffsetRef = useRef(0);
  const lastLocalSelectAtRef = useRef(0);
  const phoneHandoffGraceRef = useRef({ until: 0, videoId: "", autoPlay: false });
  const lastPhonePingSeenRef = useRef({ ping: 0, localAt: 0 });
  const lastFollowedPhoneSigRef = useRef("");
  const activeConfigRef = useRef(config);
  activeConfigRef.current = config;

  useEffect(() => {
    syncStatsServerConfig(config);
  }, [config.enabled, config.firebaseUrl, config.roomCode, config.deviceId, config.deviceName]);

  const pauseLocalAudioEngine = useCallback(() => {
    if (audioEngine.getSnapshot().playing) {
      audioEngine.togglePlay();
    }
  }, []);

  // Build Firebase state payload matching BitChord+ Connect mobile app protocol
  const buildPlayerState = useCallback(() => {
    const ctx = appRef.current;
    const snap = audioEngine.getSnapshot();
    const track = ctx.localCurrentTrack !== undefined ? ctx.localCurrentTrack : ctx.currentTrack;
    const localQ = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
    const localQIdx = ctx.localQueueIndex !== undefined ? ctx.localQueueIndex : ctx.queueIndex;
    const targetingPhone = ctx.connectTarget === "phone";
    const {
      queue: serializedQueue,
      queueIndex: serializedIndex,
      queueOffset,
    } = serializeQueueForConnect(localQ, localQIdx);
    let alignedQueue = serializedQueue;
    let alignedIndex = serializedIndex;
    if (track?.id && alignedQueue[alignedIndex]?.id !== track.id) {
      const byId = alignedQueue.findIndex((it) => it?.id === track.id);
      if (byId >= 0) {
        alignedIndex = byId;
      } else {
        alignedQueue = [
          {
            id: track.id,
            title: track.title || "YouTube Music",
            artist: formatArtists(track.artists, "YouTube Music") || "YouTube Music",
            artistId: track.artists?.[0]?.id || "",
            album: track.album?.name || "",
            albumId: track.album?.id || "",
            artwork: extractPublicArtworkUrl(track),
            duration: Math.max(0, Math.round(track.duration || 0)),
          },
          ...alignedQueue,
        ];
        alignedIndex = 0;
      }
    }
    lastQueueOffsetRef.current = queueOffset;
    const shuffleOn = Boolean(ctx.localShuffleOn !== undefined ? ctx.localShuffleOn : ctx.shuffleOn);
    const repeat = String((ctx.localRepeat !== undefined ? ctx.localRepeat : ctx.repeat) || "off");

    if (!track) {
      return {
        title: "Prêt à diffuser",
        artist: "Sélectionnez un titre sur votre mobile",
        album: "",
        artwork: "",
        videoId: "",
        currentTime: 0,
        duration: 0,
        isPlaying: false,
        volume: Math.max(0, Math.min(100, Math.round((snap.volume ?? 0.72) * 100))),
        muted: Boolean(snap.muted),
        queue: alignedQueue,
        queueIndex: alignedIndex,
        queueOffset,
        shuffleOn,
        repeat,
      };
    }

    const artistText = formatArtists(track.artists, "YouTube Music");
    const curSec = Math.max(0, Math.round(snap.position || 0));
    const durSec = Math.max(0, Math.round(snap.duration || track.duration || 0));

    return {
      title: track.title || "YouTube Music",
      artist: artistText || "YouTube Music",
      artistId: track.artists?.[0]?.id || "",
      album: track.album?.name || "",
      albumId: track.album?.id || "",
      artwork: extractPublicArtworkUrl(track),
      videoId: track.id || "",
      currentTime: durSec > 0 ? Math.min(durSec, curSec) : curSec,
      duration: durSec,
      isPlaying: targetingPhone ? false : Boolean(snap.playing),
      volume: Math.max(0, Math.min(100, Math.round((snap.volume ?? 0.72) * 100))),
      muted: Boolean(snap.muted),
      queue: alignedQueue,
      queueIndex: alignedIndex,
      queueOffset,
      shuffleOn,
      repeat,
    };
  }, []);

  const pushStateNow = useCallback(
    async (force = false) => {
      const cfg = activeConfigRef.current;
      if (!cfg.enabled || !cfg.firebaseUrl || !cfg.roomCode) return;
      const payload = buildPlayerState();
      const qIds = payload.queue.map((t) => t.id).join(",");
      const sig = `${payload.videoId}|${payload.isPlaying ? 1 : 0}|${payload.volume}|${payload.muted ? 1 : 0}|${payload.duration}|${payload.queueIndex}|${payload.queueOffset}|${payload.shuffleOn ? 1 : 0}|${payload.repeat}|${qIds}`;
      const now = Date.now();
      const minInterval = payload.isPlaying ? 15000 : 45000;
      const expectedPos =
        lastPublishedPosRef.current +
        (payload.isPlaying ? Math.max(0, (now - lastStatePushAtRef.current) / 1000) : 0);
      const posJump = Math.abs(payload.currentTime - expectedPos);
      if (!force && sig === lastStateSigRef.current && posJump < 3 && now - lastStatePushAtRef.current < minInterval) {
        return;
      }
      lastStateSigRef.current = sig;
      lastStatePushAtRef.current = now;
      lastPublishedPosRef.current = payload.currentTime;

      const url = `${cfg.firebaseUrl}/rooms/${encodeURIComponent(cfg.roomCode)}/pcs/${encodeURIComponent(cfg.deviceId)}/state.json`;
      try {
        const authedUrl = await withFirebaseAuthUrl(url);
        const res = await fetch(authedUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            lastUpdated: SERVER_TS_SENTINEL,
          }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.lastUpdated != null) updateClockFromFirebase(data.lastUpdated);
        }
      } catch {}
      if (payload.videoId) {
        try {
          localStorage.setItem("ytm_connect_last_snapshot_v1", JSON.stringify({ ...payload, lastUpdated: Date.now() }));
        } catch {}
      }
    },
    [buildPlayerState],
  );

  const pushPresence = useCallback(async (cfg, isOnline, keepalive = false) => {
    if (!cfg?.firebaseUrl || !cfg?.roomCode || !cfg?.deviceId) return;
    const room = encodeURIComponent(cfg.roomCode);
    const devId = encodeURIComponent(cfg.deviceId);
    const url = isOnline
      ? `${cfg.firebaseUrl}/rooms/${room}/pcList/${devId}.json`
      : `${cfg.firebaseUrl}/rooms/${room}/pcList/${devId}/online.json`;
    const body = isOnline
      ? JSON.stringify({
          id: cfg.deviceId,
          name: cfg.deviceName,
          platform: isMacPlatform() ? "macos" : "windows",
          online: true,
          lastPing: SERVER_TS_SENTINEL,
        })
      : "false";
    try {
      const authedUrl = keepalive ? withCachedFirebaseAuthUrl(url) : await withFirebaseAuthUrl(url);
      const res = await fetch(authedUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive,
      });
      if (res.status === 401 || res.status === 403) {
        setConnectAuthError(`Accès Firebase refusé (HTTP ${res.status}) — vérifiez Authentification Firebase`);
      } else if (res.ok) {
        setConnectAuthError("");
      }
      if (isOnline && res.ok && !keepalive) {
        const data = await res.json().catch(() => null);
        if (data?.lastPing != null) updateClockFromFirebase(data.lastPing);
      }
    } catch {}
  }, []);

  const resolveTrackWithRadio = useCallback(async (videoId, payload) => {
    const ctx = appRef.current;
    const cleanId = String(videoId || "").trim();
    if (!cleanId) return { track: null, radioTracks: [] };

    const pools = [
      ...(Array.isArray(ctx.queue) ? ctx.queue : []),
      ...(Array.isArray(ctx.likedTracks) ? ctx.likedTracks : []),
      ...(Array.isArray(ctx.playHistory) ? ctx.playHistory : []),
    ];
    const localHit = pools.find((t) => t?.id === cleanId);

    let radioTracks = [];
    if (!localHit || !payload?.title) {
      try {
        const res = await ctx.apiFetch(`/api/radio/${encodeURIComponent(cleanId)}`);
        if (Array.isArray(res?.tracks)) {
          radioTracks = res.tracks
            .map((t) => normalizeTrackShape(t))
            .filter(Boolean);
        }
      } catch {}
    }

    let resolvedMatch = localHit || radioTracks.find((t) => t.id === cleanId) || null;
    if (!resolvedMatch && !payload?.title) {
      try {
        const sRes = await ctx.apiFetch(`/api/search?q=${encodeURIComponent(cleanId)}`);
        const sHit = Array.isArray(sRes?.tracks)
          ? sRes.tracks.find((t) => t?.id === cleanId)
          : null;
        if (sHit) resolvedMatch = normalizeTrackShape(sHit);
      } catch {}
    }

    const track =
      normalizeTrackShape(resolvedMatch || { id: cleanId }, cleanId, payload);

    return {
      track,
      radioTracks: radioTracks.filter((t) => t.id !== cleanId),
    };
  }, []);

  const seekWhenReady = useCallback((expectedTrackId, targetSec, pauseAfterLoad = false) => {
    const startSec = Number(targetSec || 0);
    const shouldSeek = Number.isFinite(startSec) && startSec > 1;
    if (!shouldSeek && !pauseAfterLoad) return;
    let done = false;
    let unsub = null;
    const finish = () => {
      done = true;
      if (unsub) {
        try {
          unsub();
        } catch {}
        unsub = null;
      }
    };
    const apply = () => {
      if (done) return false;
      const snap = audioEngine.getSnapshot();
      const ctx = appRef.current;
      const curTrk = ctx.localCurrentTrack !== undefined ? ctx.localCurrentTrack : ctx.currentTrack;
      if (
        (curTrk?.id === expectedTrackId || snap.currentTrack?.id === expectedTrackId) &&
        !snap.buffering &&
        (snap.duration > 0 || !shouldSeek)
      ) {
        finish();
        if (shouldSeek) {
          const maxSeek = snap.duration > 0 ? Math.max(0, Math.floor(snap.duration) - 1) : startSec;
          audioEngine.seekTo(Math.min(Math.max(0, startSec), maxSeek));
        }
        if (pauseAfterLoad) {
          pauseLocalAudioEngine();
        }
        return true;
      }
      return false;
    };
    unsub = audioEngine.subscribe(() => {
      apply();
    });
    let attempts = 0;
    const poll = () => {
      if (done || apply()) return;
      attempts += 1;
      if (attempts < 24) {
        window.setTimeout(poll, 250);
      } else {
        finish();
      }
    };
    window.setTimeout(poll, 200);
  }, [pauseLocalAudioEngine]);

  const executeCommand = useCallback(
    async (cmdData) => {
      if (!cmdData || typeof cmdData !== "object" || !cmdData.action) return;
      const ctx = appRef.current;
      const action = String(cmdData.action || "").toUpperCase();
      if (action === "PAUSE") {
        // Phone paused this PC (e.g. unified Connect handoff to phone): allow PC to mirror phone immediately.
        lastLocalSelectAtRef.current = 0;
      } else if (
        action === "PLAY" ||
        action === "TOGGLE_PLAY" ||
        action === "PLAY_TRACK" ||
        action === "PLAY_QUEUE" ||
        action === "NEXT" ||
        action === "PREV" ||
        action === "SEEK" ||
        action === "JUMP_TO"
      ) {
        lastLocalSelectAtRef.current = Date.now();
        if (ctx.connectTarget === "phone") {
          ctx.setConnectTarget?.("local");
        }
      }
      const payload =
        cmdData.payload && typeof cmdData.payload === "object" ? cmdData.payload : cmdData;
      const resolveQueueIdx = (relRaw, absRaw, vidRaw) => {
        const rawQ = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
        const q = Array.isArray(rawQ) ? rawQ : [];
        const vid = vidRaw ? String(vidRaw).trim() : "";
        const absIdx = Number(absRaw);
        const relIdx = Number(relRaw);
        const offset = Number(lastQueueOffsetRef.current || 0);
        if (Number.isInteger(absIdx) && absIdx >= 0 && absIdx < q.length && (!vid || q[absIdx]?.id === vid)) {
          return absIdx;
        }
        if (Number.isInteger(relIdx) && relIdx >= 0) {
          const mapped = offset + relIdx;
          if (mapped >= 0 && mapped < q.length && (!vid || q[mapped]?.id === vid)) {
            return mapped;
          }
          if (relIdx < q.length && (!vid || q[relIdx]?.id === vid)) {
            return relIdx;
          }
        }
        if (vid) {
          const byId = q.findIndex((t) => t?.id === vid);
          if (byId >= 0) return byId;
        }
        return Number.isInteger(relIdx) && relIdx >= 0 && relIdx < q.length ? relIdx : -1;
      };

      switch (action) {
        case "PLAY": {
          const snap = audioEngine.getSnapshot();
          const localTrk = ctx.localCurrentTrack !== undefined ? ctx.localCurrentTrack : ctx.currentTrack;
          const localQ = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
          const localIdx = ctx.localQueueIndex !== undefined ? ctx.localQueueIndex : ctx.queueIndex;
          if (!snap.playing) {
            if (audioEngine.currentTrack) {
              audioEngine.togglePlay();
            } else if (Array.isArray(localQ) && localQ.length > 0) {
              ctx.playTracks?.(localQ, Math.max(0, localIdx || 0), { forceLocal: true });
            } else if (localTrk) {
              ctx.playTracks?.([localTrk], 0, { forceLocal: true });
            }
          }
          break;
        }

        case "PAUSE": {
          const snap = audioEngine.getSnapshot();
          if (snap.playing) {
            audioEngine.togglePlay();
          }
          break;
        }

        case "TOGGLE_PLAY": {
          const localTrk = ctx.localCurrentTrack !== undefined ? ctx.localCurrentTrack : ctx.currentTrack;
          const localQ = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
          const localIdx = ctx.localQueueIndex !== undefined ? ctx.localQueueIndex : ctx.queueIndex;
          if (audioEngine.currentTrack) {
            audioEngine.togglePlay();
          } else if (Array.isArray(localQ) && localQ.length > 0) {
            ctx.playTracks?.(localQ, Math.max(0, localIdx || 0), { forceLocal: true });
          } else if (localTrk) {
            ctx.playTracks?.([localTrk], 0, { forceLocal: true });
          }
          break;
        }

        case "NEXT":
          ctx.nextTrack?.();
          break;

        case "PREV":
          ctx.prevTrack?.();
          break;

        case "SEEK": {
          const val = Number(payload.value ?? payload.seconds);
          if (Number.isFinite(val)) {
            audioEngine.seekTo(val);
          }
          break;
        }

        case "SET_VOLUME": {
          const val = Number(payload.value ?? payload.volume);
          if (Number.isFinite(val)) {
            audioEngine.setVolume(Math.max(0, Math.min(100, val)) / 100);
          }
          break;
        }

        case "LIKE":
          if (ctx.currentTrack) {
            ctx.toggleLike?.(ctx.currentTrack);
          }
          break;

        case "PLAY_TRACK": {
          const vId = String(payload.videoId || "").trim();
          const listId = payload.playlistId ? String(payload.playlistId).trim() : "";
          if (!vId) break;

          if (listId) {
            try {
              const plData = await ctx.apiFetch(`/api/playlist/${encodeURIComponent(listId)}`);
              const plTracks = Array.isArray(plData?.tracks)
                ? plData.tracks.map((t) => normalizeTrackShape(t)).filter(Boolean)
                : [];
              const idx = plTracks.findIndex((t) => t.id === vId);
              if (idx >= 0) {
                ctx.playTracks?.(plTracks, idx, { forceLocal: true });
                break;
              }
            } catch {}
          }

          const { track, radioTracks } = await resolveTrackWithRadio(vId, payload);
          if (track) {
            ctx.playTracks?.(radioTracks.length > 0 ? [track, ...radioTracks] : [track], 0, { forceLocal: true });
          }
          break;
        }

        case "ADD_TO_QUEUE": {
          const vId = String(payload.videoId || "").trim();
          if (!vId) break;
          const { track } = await resolveTrackWithRadio(vId, payload);
          if (track) {
            ctx.enqueue?.(track);
          }
          break;
        }

        case "PLAY_NEXT": {
          const vId = String(payload.videoId || "").trim();
          if (!vId) break;
          const { track } = await resolveTrackWithRadio(vId, payload);
          if (track) {
            ctx.enqueueNext?.(track);
          }
          break;
        }

        case "PLAY_QUEUE": {
          const autoPlay = payload.autoPlay !== false && payload.autoPlay !== "false";
          const startSec = Math.max(0, Number(payload.startSeconds ?? payload.seconds ?? 0));
          const rawTracks = toConnectQueueArray(payload.tracks ?? payload.queue);
          const normalized = rawTracks
            .map((t) => normalizeTrackShape(t, t?.id || t?.videoId || "", t))
            .filter(Boolean);
          if (normalized.length > 0) {
            const rawIdx = Number(payload.startIndex ?? payload.index ?? 0) || 0;
            const startIdx = Math.max(0, Math.min(normalized.length - 1, rawIdx));
            ctx.playTracks?.(normalized, startIdx, { forceLocal: true });
            const targetId = normalized[startIdx]?.id;
            if (targetId && (startSec > 1 || !autoPlay)) {
              seekWhenReady(targetId, startSec, !autoPlay);
            }
          } else {
            const vId = String(payload.videoId || "").trim();
            if (vId) {
              const { track, radioTracks } = await resolveTrackWithRadio(vId, payload);
              if (track) {
                ctx.playTracks?.(radioTracks.length > 0 ? [track, ...radioTracks] : [track], 0, { forceLocal: true });
                if (startSec > 1 || !autoPlay) {
                  seekWhenReady(track.id, startSec, !autoPlay);
                }
              }
            }
          }
          break;
        }

        case "JUMP_TO": {
          const resolved = resolveQueueIdx(payload.index, payload.absoluteIndex, payload.videoId);
          if (resolved >= 0) {
            ctx.jumpToQueue?.(resolved);
          }
          break;
        }

        case "REMOVE_FROM_QUEUE": {
          const resolved = resolveQueueIdx(payload.index, payload.absoluteIndex, payload.videoId);
          if (resolved >= 0) {
            ctx.removeFromQueue?.(resolved);
          }
          break;
        }

        case "MOVE_IN_QUEUE": {
          const rawQ = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
          const q = Array.isArray(rawQ) ? rawQ : [];
          const offset = Number(lastQueueOffsetRef.current || 0);
          const absFrom = Number(payload.fromAbsolute);
          const absTo = Number(payload.toAbsolute);
          const relFrom = Number(payload.from);
          const relTo = Number(payload.to);
          const vid = payload.videoId ? String(payload.videoId).trim() : "";
          const from = Number.isInteger(absFrom) && absFrom >= 0 && absFrom < q.length && (!vid || q[absFrom]?.id === vid)
            ? absFrom
            : (vid && Number.isInteger(relFrom) && q[offset + relFrom]?.id === vid ? offset + relFrom : relFrom);
          const to = Number.isInteger(absTo) && absTo >= 0 && absTo < q.length
            ? absTo
            : (offset > 0 && Number.isInteger(relTo) && offset + relTo < q.length ? offset + relTo : relTo);
          if (Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= 0 && from < q.length && to < q.length) {
            ctx.moveInQueue?.(from, to);
          }
          break;
        }

        case "TOGGLE_SHUFFLE":
          ctx.shuffleUpcoming?.();
          break;

        case "SET_REPEAT": {
          const mode = String(payload.mode || "").toLowerCase();
          if (mode === "off" || mode === "all" || mode === "one") {
            ctx.setRepeat?.(mode);
          }
          break;
        }

        case "CLEAR_QUEUE": {
          const rawQ = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
          const curIdx = Number(ctx.localQueueIndex !== undefined ? ctx.localQueueIndex : ctx.queueIndex) || 0;
          const total = Array.isArray(rawQ) ? rawQ.length : 0;
          for (let i = total - 1; i > curIdx; i -= 1) {
            ctx.removeFromQueue?.(i);
          }
          break;
        }

        default:
          break;
      }

      window.setTimeout(() => {
        pushStateNow(true);
      }, 250);
    },
    [pushStateNow, resolveTrackWithRadio, seekWhenReady],
  );

  // Firebase RTDB SSE + Presence lifecycle
  useEffect(() => {
    fetch("/api/stats/sync-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    }).catch(() => {});

    if (!config.enabled || !config.firebaseUrl || !config.roomCode) {
      setStatus("offline");
      pushPresence(config, false, false);
      return;
    }

    let cancelled = false;
    let es = null;
    let heartbeatId = 0;
    let reconnectTimerId = 0;

    setStatus("connecting");
    pushPresence(config, true, false);
    pushStateNow(true);

    const streamUrl = `${config.firebaseUrl}/rooms/${encodeURIComponent(config.roomCode)}/pcs/${encodeURIComponent(config.deviceId)}/command.json`;

    let isFirstSnapshot = true;
    const handleStreamMessage = (rawData) => {
      if (cancelled || !rawData) return;
      const wasInitial = isFirstSnapshot;
      isFirstSnapshot = false;
      try {
        const parsed = JSON.parse(rawData);
        const cmdData =
          parsed && typeof parsed === "object" && "data" in parsed ? parsed.data : parsed;
        if (!cmdData || typeof cmdData !== "object" || !cmdData.action) return;

        const commandId = cmdData.id || `${cmdData.action}_${cmdData.timestamp}`;
        if (!commandId || commandId === lastCmdIdRef.current) return;
        lastCmdIdRef.current = commandId;

        if (wasInitial) {
          const ts = Number(cmdData.timestamp || 0);
          if (!serverClockCalibrated || Math.abs(getServerNow() - ts) > 8000) {
            return;
          }
        }

        executeCommand(cmdData);
      } catch {}
    };

    const scheduleReconnectIfClosed = () => {
      if (cancelled || reconnectTimerId) return;
      reconnectTimerId = window.setTimeout(() => {
        reconnectTimerId = 0;
        if (!cancelled) {
          setReconnectSeq((n) => n + 1);
        }
      }, 3000);
    };

    (async () => {
      try {
        const authedStreamUrl = await withFirebaseAuthUrl(streamUrl);
        if (cancelled) return;
        es = new EventSource(authedStreamUrl);
        es.addEventListener("put", (e) => handleStreamMessage(e.data));
        es.addEventListener("patch", (e) => handleStreamMessage(e.data));
        es.onopen = () => {
          if (!cancelled) {
            if (reconnectTimerId) {
              window.clearTimeout(reconnectTimerId);
              reconnectTimerId = 0;
            }
            setStatus("connected");
            pushPresence(config, true, false);
            pushStateNow(true);
          }
        };
        es.onerror = () => {
          if (!cancelled) {
            setStatus("connecting");
            // macOS WKWebView sometimes closes EventSource cleanly instead of auto-retrying
            if (es && es.readyState === EventSource.CLOSED) {
              scheduleReconnectIfClosed();
            }
          }
        };
      } catch {
        setStatus("offline");
        scheduleReconnectIfClosed();
      }
    })();

    heartbeatId = window.setInterval(() => {
      if (!cancelled) {
        pushPresence(config, true, false);
      }
    }, 25000);

    const onWakeOrOnline = () => {
      if (cancelled || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
      pushPresence(config, true, false);
      pushStateNow(true);
      if (!es || es.readyState === EventSource.CLOSED) {
        setReconnectSeq((n) => n + 1);
      }
    };
    const onFirebaseAuthChanged = () => {
      if (!cancelled) setReconnectSeq((n) => n + 1);
    };
    const onBeforeUnload = () => {
      pushPresence(config, false, true);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("online", onWakeOrOnline);
    window.addEventListener("ytm:firebase-auth-changed", onFirebaseAuthChanged);
    document.addEventListener("visibilitychange", onWakeOrOnline);

    return () => {
      cancelled = true;
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("online", onWakeOrOnline);
      window.removeEventListener("ytm:firebase-auth-changed", onFirebaseAuthChanged);
      document.removeEventListener("visibilitychange", onWakeOrOnline);
      if (heartbeatId) window.clearInterval(heartbeatId);
      if (reconnectTimerId) window.clearTimeout(reconnectTimerId);
      if (es) {
        try {
          es.close();
        } catch {}
      }
    };
  }, [config, reconnectSeq, executeCommand, pushPresence, pushStateNow]);

  // Push playback state immediately on LOCAL track / play / pause / volume / queue changes
  const localQueueVal = app.localQueue !== undefined ? app.localQueue : app.queue;
  const localQueueIdxVal = app.localQueueIndex !== undefined ? app.localQueueIndex : app.queueIndex;
  const localTrackVal = app.localCurrentTrack !== undefined ? app.localCurrentTrack : app.currentTrack;
  const localPlayVal = app.localPlayback !== undefined ? app.localPlayback : app.playback;
  const localShuffleVal = app.localShuffleOn !== undefined ? app.localShuffleOn : app.shuffleOn;
  const localRepeatVal = app.localRepeat !== undefined ? app.localRepeat : app.repeat;
  const queueSig = Array.isArray(localQueueVal)
    ? `${localQueueVal.length}:${localQueueIdxVal ?? 0}:${localQueueVal.map((t) => t?.id || "").slice(0, 8).join(",")}`
    : "0";
  useEffect(() => {
    if (!config.enabled) return;
    pushStateNow(true);
  }, [
    config.enabled,
    config.roomCode,
    config.firebaseUrl,
    app.connectTarget,
    localTrackVal?.id,
    localPlayVal?.playing,
    localPlayVal?.muted,
    localPlayVal?.volume,
    localPlayVal?.duration,
    localShuffleVal,
    localRepeatVal,
    queueSig,
    pushStateNow,
  ]);

  useEffect(() => {
    if (!config.enabled) return;
    const ms = localPlayVal?.playing ? 15000 : 45000;
    const id = window.setInterval(() => {
      pushStateNow(false);
    }, ms);
    return () => window.clearInterval(id);
  }, [config.enabled, localPlayVal?.playing, pushStateNow]);

  const MODAL_WIDTH = 336;

  // ───── Bidirectional: observe & control the phone via SSE (PC ↔ Téléphone) ─────
  const [phoneInfo, setPhoneInfo] = useState(null);
  const [phoneState, setPhoneState] = useState(null);
  useEffect(() => {
    if (!config.enabled || !config.bidirectional || !config.firebaseUrl || !config.roomCode) {
      setPhoneInfo(null);
      setPhoneState(null);
      if (appRef.current?.connectTarget === "phone") {
        appRef.current.setConnectTarget?.("local");
      }
      return undefined;
    }
    const base = `${config.firebaseUrl}/rooms/${encodeURIComponent(config.roomCode)}`;
    const phoneSseUrl = `${base}/phone.json`;
    let cancelled = false;
    let es = null;
    let reconnectTimerId = 0;

    const recordPhonePing = (infoObj) => {
      const ping = Number(infoObj?.lastPing || 0);
      if (infoObj?.online && ping > 0 && ping !== lastPhonePingSeenRef.current.ping) {
        lastPhonePingSeenRef.current = { ping, localAt: Date.now() };
      }
    };

    const handlePhoneEvent = (ev) => {
      if (cancelled) return;
      const isPatch = ev.type === "patch";
      try {
        const parsed = JSON.parse(ev.data || "null");
        if (!parsed || typeof parsed !== "object") return;
        const path = String(parsed.path || "/");
        const data = parsed.data;
        if (path === "/") {
          if (!data || typeof data !== "object") {
            if (!isPatch) {
              setPhoneInfo(null);
              setPhoneState(null);
            }
            return;
          }
          if (data.info !== undefined) {
            const infoObj = data.info && typeof data.info === "object" ? data.info : null;
            if (infoObj) recordPhonePing(infoObj);
            setPhoneInfo((prev) => (isPatch && infoObj ? { ...(prev || {}), ...infoObj } : infoObj));
          } else if (!isPatch) {
            setPhoneInfo(null);
          }
          if (data.state !== undefined) {
            const stObj = data.state && typeof data.state === "object" ? data.state : null;
            setPhoneState((prev) => {
              if (!stObj) return isPatch ? prev : null;
              const merged = isPatch && prev ? { ...prev, ...stObj } : stObj;
              return { ...merged, queue: toConnectQueueArray(merged.queue) };
            });
          } else if (!isPatch) {
            setPhoneState(null);
          }
        } else if (path === "/info") {
          const infoObj = data && typeof data === "object" ? data : null;
          if (infoObj) recordPhonePing(infoObj);
          setPhoneInfo((prev) => (isPatch && infoObj ? { ...(prev || {}), ...infoObj } : infoObj));
        } else if (path.startsWith("/info/")) {
          const k = path.slice("/info/".length).split("/")[0];
          setPhoneInfo((prev) => {
            const next = { ...(prev || {}), [k]: data };
            recordPhonePing(next);
            return next;
          });
        } else if (path === "/state") {
          const stObj = data && typeof data === "object" ? data : null;
          setPhoneState((prev) => {
            if (!stObj) return isPatch ? prev : null;
            const merged = isPatch && prev ? { ...prev, ...stObj } : stObj;
            return { ...merged, queue: toConnectQueueArray(merged.queue) };
          });
        } else if (path.startsWith("/state/queue/")) {
          const idxKey = path.slice("/state/queue/".length).split("/")[0];
          const idx = Number(idxKey);
          if (Number.isInteger(idx) && idx >= 0) {
            setPhoneState((prev) => {
              const prevObj = prev && typeof prev === "object" ? prev : {};
              const nextQ = [...toConnectQueueArray(prevObj.queue)];
              if (data === null) nextQ.splice(idx, 1);
              else if (typeof data === "object") nextQ[idx] = { ...(nextQ[idx] || {}), ...data };
              return { ...prevObj, queue: nextQ.filter(Boolean) };
            });
          }
        } else if (path.startsWith("/state/")) {
          const k = path.slice("/state/".length).split("/")[0];
          const val = k === "queue" ? toConnectQueueArray(data) : data;
          setPhoneState((prev) => ({ ...(prev || {}), [k]: val }));
        }
      } catch {}
    };

    // Fast cached startup hydration so the last Connect song shows immediately
    try {
      const cachedRaw = localStorage.getItem("ytm_connect_last_snapshot_v1");
      if (cachedRaw) {
        const cachedSnap = JSON.parse(cachedRaw);
        if (cachedSnap?.videoId) {
          appRef.current?.hydrateInitialConnectTrack?.(cachedSnap);
        }
      }
    } catch {}

    const fetchPhoneSnapshot = async () => {
      try {
        const [phoneUrl, pcListUrl, selfStateUrl] = await Promise.all([
          withFirebaseAuthUrl(phoneSseUrl),
          withFirebaseAuthUrl(`${base}/pcList.json`),
          withFirebaseAuthUrl(`${base}/pcs/${encodeURIComponent(config.deviceId)}/state.json`),
        ]);
        const [rPhone, rPcs, rSelf] = await Promise.all([
          fetch(phoneUrl),
          fetch(pcListUrl),
          fetch(selfStateUrl).catch(() => null),
        ]);
        if (rPhone.status === 401 || rPhone.status === 403 || rPcs.status === 401 || rPcs.status === 403) {
          if (!cancelled) {
            const code = rPhone.status === 401 || rPhone.status === 403 ? rPhone.status : rPcs.status;
            setConnectAuthError(`Accès Firebase refusé (HTTP ${code}) — connectez-vous dans Paramètres → Authentification Firebase`);
          }
          return;
        }
        let remotePhoneSnap = null;
        if (rPhone.ok) {
          const data = await rPhone.json().catch(() => null);
          if (!cancelled && data && typeof data === "object") {
            setConnectAuthError("");
            const infoObj = data.info && typeof data.info === "object" ? data.info : null;
            if (infoObj) recordPhonePing(infoObj);
            if (infoObj) setPhoneInfo(infoObj);
            if (data.state && typeof data.state === "object") {
              const cleanState = { ...data.state, queue: toConnectQueueArray(data.state.queue) };
              setPhoneState(cleanState);
              remotePhoneSnap = cleanState;
            }
          }
        }
        const selfSnap = rSelf?.ok ? await rSelf.json().catch(() => null) : null;
        const candidates = [remotePhoneSnap, selfSnap].filter((s) => s && s.videoId);
        if (!cancelled && candidates.length > 0) {
          candidates.sort((a, b) => Number(b.lastUpdated || 0) - Number(a.lastUpdated || 0));
          const latest = candidates[0];
          try {
            localStorage.setItem("ytm_connect_last_snapshot_v1", JSON.stringify(latest));
          } catch {}
          appRef.current?.hydrateInitialConnectTrack?.(latest);
        }
        if (rPcs.ok) {
          const pcMap = await rPcs.json().catch(() => null);
          if (!cancelled && pcMap && typeof pcMap === "object") {
            const now = getServerNow();
            const peers = Object.entries(pcMap)
              .filter(([id, info]) => id !== config.deviceId && info && typeof info === "object")
              .map(([id, info]) => {
                const ping = Number(info.lastPing || 0);
                const online = Boolean(
                  info.online && (!serverClockCalibrated || Math.abs(now - ping) < 75000),
                );
                return { id, name: String(info.name || "Ordinateur"), online, lastPing: ping };
              })
              .filter((p) => p.online);
            setPeerPcs(peers);
          } else if (!cancelled) {
            setPeerPcs([]);
          }
        }
      } catch {}
    };

    fetchPhoneSnapshot();

    const connectPhoneSse = async () => {
      if (cancelled) return;
      try {
        const authedSseUrl = await withFirebaseAuthUrl(phoneSseUrl);
        if (cancelled) return;
        es = new EventSource(authedSseUrl);
        es.addEventListener("put", handlePhoneEvent);
        es.addEventListener("patch", handlePhoneEvent);
        es.onerror = () => {
          if (cancelled) return;
          try {
            es?.close();
          } catch {}
          es = null;
          if (!reconnectTimerId) {
            reconnectTimerId = window.setTimeout(() => {
              reconnectTimerId = 0;
              connectPhoneSse();
            }, 5000);
          }
        };
      } catch {}
    };

    connectPhoneSse();

    const onFbAuth = () => {
      if (cancelled) return;
      try {
        es?.close();
      } catch {}
      es = null;
      fetchPhoneSnapshot();
      connectPhoneSse();
    };
    window.addEventListener("ytm:firebase-auth-changed", onFbAuth);

    const peerPollId = window.setInterval(fetchPhoneSnapshot, 20000);

    return () => {
      cancelled = true;
      window.removeEventListener("ytm:firebase-auth-changed", onFbAuth);
      window.clearInterval(peerPollId);
      if (reconnectTimerId) window.clearTimeout(reconnectTimerId);
      if (es) {
        try {
          es.close();
        } catch {}
      }
    };
  }, [config.enabled, config.bidirectional, config.firebaseUrl, config.roomCode, config.deviceId, reconnectSeq]);

  const phoneOnline = Boolean(
    phoneInfo?.online &&
      ((serverClockCalibrated &&
        Math.abs(getServerNow() - Number(phoneInfo?.lastPing || 0)) < 75000) ||
        Date.now() - Number(lastPhonePingSeenRef.current?.localAt || 0) < 75000),
  );

  // Sync live phone playback state into AppProvider so Desktop mirrors Phone at 100%
  useEffect(() => {
    if (!config.enabled || !config.bidirectional) {
      appRef.current?.setConnectRemoteState?.(null);
      return;
    }
    if (
      phoneOnline &&
      phoneState &&
      (phoneState.videoId || toConnectQueueArray(phoneState.queue).length > 0)
    ) {
      const grace = phoneHandoffGraceRef.current;
      const inGrace = Date.now() < grace.until && grace.autoPlay;
      if (inGrace) {
        if (phoneState.isPlaying) {
          grace.until = 0;
        } else {
          // Keep optimistic playing mirror while the phone loads and buffers the handoff queue
          return;
        }
      }
      if (phoneState?.videoId) {
        try {
          localStorage.setItem("ytm_connect_last_snapshot_v1", JSON.stringify(phoneState));
        } catch {}
      }
      appRef.current?.setConnectRemoteState?.({
        state: phoneState,
        deviceName: phoneInfo?.name || "Téléphone BitChord+",
      });
    } else {
      appRef.current?.setConnectRemoteState?.(null);
    }
  }, [config.enabled, config.bidirectional, phoneOnline, phoneState, phoneInfo?.name]);

  // Auto-follow Phone playback on Desktop when Phone is actively playing in the single Connect session
  useEffect(() => {
    if (!config.enabled || !phoneOnline) return;
    if (!phoneState?.videoId) return;
    const updatedAt = Number(phoneState.lastUpdated || 0);
    const phoneSig = `${phoneState.videoId}:${phoneState.isPlaying ? 1 : 0}:${updatedAt}:${phoneState.activeDevice || ""}`;
    const hadPreviousSig = Boolean(lastFollowedPhoneSigRef.current);
    const changed = phoneSig !== lastFollowedPhoneSigRef.current;
    lastFollowedPhoneSigRef.current = phoneSig;

    if (!phoneState.isPlaying || phoneState.activeDevice === "pc") return;
    if (serverClockCalibrated && Math.abs(getServerNow() - updatedAt) > 35000) return;
    if (!config.autoConnect && appRef.current?.connectTarget !== "phone") return;

    const isPlayingLocally = Boolean(audioEngine.getSnapshot().playing);
    if (lastLocalSelectAtRef.current > 0 && Date.now() - lastLocalSelectAtRef.current < (isPlayingLocally ? 4500 : 2000)) {
      return;
    }
    if (isPlayingLocally) {
      if (!hadPreviousSig || !changed) return;
      pauseLocalAudioEngine();
    }
    if (appRef.current?.connectTarget !== "phone") {
      appRef.current?.setConnectTarget?.("phone");
    }
  }, [
    config.enabled,
    config.autoConnect,
    phoneOnline,
    phoneState?.isPlaying,
    phoneState?.videoId,
    phoneState?.lastUpdated,
    phoneState?.activeDevice,
    pauseLocalAudioEngine,
  ]);

  const sendPhoneCommand = useCallback(
    async (action, payload) => {
      const cfg = activeConfigRef.current;
      if (!cfg.enabled || !cfg.firebaseUrl || !cfg.roomCode) return;
      const now = Date.now();
      const body = { id: `${action}_${now}_${Math.random().toString(36).slice(2, 8)}`, timestamp: SERVER_TS_SENTINEL, action };
      if (payload) body.payload = payload;
      try {
        const cmdUrl = await withFirebaseAuthUrl(
          `${cfg.firebaseUrl}/rooms/${encodeURIComponent(cfg.roomCode)}/phoneCommand.json`,
        );
        const res = await fetch(cmdUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.timestamp != null) updateClockFromFirebase(data.timestamp);
        }
      } catch {}
    },
    [],
  );

  useEffect(() => {
    const ref = app.connectPhoneBridgeRef;
    if (!ref) return undefined;
    if (!config.enabled || !config.bidirectional) {
      ref.current = null;
      return undefined;
    }
    ref.current = {
      sendCommand: (action, payload) => sendPhoneCommand(action, payload),
      playQueue: (tracks, startIndex = 0) => {
        const list = Array.isArray(tracks) ? tracks : [];
        if (!list.length) return;
        const clamped = Math.max(0, Math.min(list.length - 1, Number(startIndex) || 0));
        const { queue: sliced, queueIndex: relIdx } = serializeQueueForConnect(list, clamped);
        const sel = sliced[relIdx] || sliced[0];
        if (sel) {
          phoneHandoffGraceRef.current = {
            until: Date.now() + 7000,
            videoId: String(sel.id || ""),
            autoPlay: true,
          };
          appRef.current?.setConnectRemoteState?.({
            deviceName: phoneInfo?.name || "Téléphone BitChord+",
            state: {
              title: sel.title || "YouTube Music",
              artist: sel.artist || "YouTube Music",
              artistId: sel.artistId || "",
              album: sel.album || "",
              albumId: sel.albumId || "",
              artwork: sel.artwork || "",
              videoId: sel.id || "",
              currentTime: 0,
              duration: Number(sel.duration || 0),
              isPlaying: true,
              volume: 100,
              queue: sliced,
              queueIndex: relIdx,
              lastUpdated: getServerNow(),
            },
          });
        }
        sendPhoneCommand("PLAY_QUEUE", { tracks: sliced, queue: sliced, index: relIdx, startIndex: relIdx });
      },
      jumpToQueue: (index, videoId) =>
        sendPhoneCommand("JUMP_TO", { index, ...(videoId ? { videoId } : {}) }),
      enqueueTrack: (track) => {
        if (!track?.id) return;
        sendPhoneCommand("ADD_TO_QUEUE", {
          videoId: track.id,
          title: track.title || "",
          artist: formatArtists(track.artists, "YouTube Music"),
          artistId: track.artists?.[0]?.id || "",
          album: track.album?.name || "",
          albumId: track.album?.id || "",
          artwork: extractPublicArtworkUrl(track),
          duration: Math.max(0, Math.round(Number(track.duration || 0))),
        });
      },
      playNextTrack: (track) => {
        if (!track?.id) return;
        sendPhoneCommand("PLAY_NEXT", {
          videoId: track.id,
          title: track.title || "",
          artist: formatArtists(track.artists, "YouTube Music"),
          artistId: track.artists?.[0]?.id || "",
          album: track.album?.name || "",
          albumId: track.album?.id || "",
          artwork: extractPublicArtworkUrl(track),
          duration: Math.max(0, Math.round(Number(track.duration || 0))),
        });
      },
      removeFromQueue: (index, videoId) =>
        sendPhoneCommand("REMOVE_FROM_QUEUE", { index, ...(videoId ? { videoId } : {}) }),
      moveInQueue: (from, to) => sendPhoneCommand("MOVE_IN_QUEUE", { from, to }),
    };
    return () => {
      ref.current = null;
    };
  }, [app.connectPhoneBridgeRef, config.enabled, config.bidirectional, sendPhoneCommand]);

  const sendPcPlaybackToPhone = (stSnapshot = null, autoPlay = true) => {
    const st = stSnapshot || buildPlayerState();
    if (!st.videoId) return;
    const fallbackTrack = {
      id: st.videoId,
      title: st.title,
      artist: st.artist,
      artistId: st.artistId || "",
      album: st.album,
      albumId: st.albumId || "",
      artwork: st.artwork,
      duration: st.duration,
    };
    const queue = Array.isArray(st.queue) && st.queue.length > 0 ? [...st.queue] : [fallbackTrack];
    let idx = Array.isArray(st.queue) && st.queue.length > 0 ? st.queueIndex : 0;
    if (queue[idx]?.id !== st.videoId) {
      const found = queue.findIndex((it) => it?.id === st.videoId);
      if (found >= 0) {
        idx = found;
      } else {
        queue.unshift(fallbackTrack);
        idx = 0;
      }
    }
    phoneHandoffGraceRef.current = {
      until: Date.now() + 7000,
      videoId: String(st.videoId || ""),
      autoPlay: Boolean(autoPlay),
    };
    appRef.current?.setConnectRemoteState?.({
      deviceName: phoneInfo?.name || "Téléphone BitChord+",
      state: {
        ...st,
        isPlaying: Boolean(autoPlay),
        queue,
        queueIndex: idx,
        activeDevice: "phone",
        lastUpdated: getServerNow(),
      },
    });
    app.setConnectTarget?.("phone");
    pauseLocalAudioEngine();
    sendPhoneCommand("PLAY_QUEUE", {
      queue,
      tracks: queue,
      index: idx,
      startIndex: idx,
      startSeconds: st.currentTime,
      autoPlay: Boolean(autoPlay),
    });
  };

  const selectLocalTarget = () => {
    lastLocalSelectAtRef.current = Date.now();
    const wasPhone = app.connectTarget === "phone";
    app.setConnectTarget?.("local");
    if (wasPhone && phoneOnline) {
      sendPhoneCommand("HANDOFF_TO_PC", { deviceId: config.deviceId, pcAlreadyLoaded: true });
      if (phoneState?.videoId) {
        const toLocalTrack = (it) => {
          if (!it) return null;
          const id = String(it.id || it.videoId || "").trim();
          if (!id) return null;
          return {
            id,
            title: it.title || "YouTube Music",
            artists: String(it.artist || "YouTube Music")
              .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
              .map((s) => s.trim())
              .filter(Boolean)
              .map((name, idx) => ({ name, id: idx === 0 && it.artistId ? it.artistId : null })),
            album: it.album || it.albumId ? { name: it.album || "", id: it.albumId || null } : null,
            duration: Math.max(0, Number(it.duration || 0)),
            thumbs: it.artwork
              ? [{ url: it.artwork, width: 544, height: 544 }]
              : [{ url: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, width: 480, height: 360 }],
          };
        };
        const rawList = toConnectQueueArray(phoneState.queue);
        let handoffTracks = rawList.map(toLocalTrack).filter(Boolean);
        let handoffIdx = handoffTracks.findIndex((t) => t.id === phoneState.videoId);
        if (handoffIdx < 0) {
          const single = toLocalTrack({
            id: phoneState.videoId,
            title: phoneState.title,
            artist: phoneState.artist,
            album: phoneState.album,
            artwork: phoneState.artwork,
            duration: phoneState.duration,
          });
          if (single) {
            handoffTracks = [single, ...handoffTracks];
            handoffIdx = 0;
          }
        }
        if (handoffTracks.length > 0 && handoffIdx >= 0) {
          const targetId = handoffTracks[handoffIdx].id;
          const baseSec = Math.max(0, Number(phoneState.currentTime || 0));
          const elapsedSec =
            phoneState.isPlaying && Number(phoneState.lastUpdated) > 0
              ? Math.min(20, Math.max(0, (getServerNow() - Number(phoneState.lastUpdated)) / 1000))
              : 0;
          const durSec = Number(phoneState.duration || 0);
          const seekTarget =
            durSec > 0
              ? Math.min(Math.max(0, durSec - 1), baseSec + elapsedSec)
              : baseSec + elapsedSec;
          const shouldPauseAfterLoad = !phoneState.isPlaying;
          appRef.current?.playTracks?.(handoffTracks, handoffIdx, { forceLocal: true });
          seekWhenReady(targetId, seekTarget, shouldPauseAfterLoad);
        }
      }
    }
  };

  const selectPhoneTarget = () => {
    if (!phoneOnline) return;
    if (app.connectTarget === "phone") return;
    const wasPlayingLocally = Boolean(audioEngine.getSnapshot().playing);
    const st = buildPlayerState();
    if (st.videoId && (wasPlayingLocally || !phoneState?.isPlaying || !phoneState?.videoId)) {
      sendPcPlaybackToPhone(st, wasPlayingLocally);
    } else {
      app.setConnectTarget?.("phone");
    }
  };
  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.max(
      12,
      Math.min(
        window.innerWidth - MODAL_WIDTH - 12,
        rect.left + rect.width / 2 - MODAL_WIDTH / 2,
      ),
    );
    const bottom = Math.max(12, window.innerHeight - rect.top + 12);
    setPos({ left, bottom });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || popoverRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const dotClass = !config.enabled
    ? "is-offline"
    : phoneOnline
      ? "is-online"
      : "is-offline";

  const isTargetingPhone = Boolean(
    config.enabled && phoneOnline && app.connectTarget === "phone",
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`bar-btn pro-connect-btn${open || isTargetingPhone || (config.enabled && phoneOnline) ? " active" : ""}`}
        title={
          config.enabled
            ? isTargetingPhone
              ? `BitChord+ Connect — Lecture sur ${phoneInfo?.name || "Téléphone"}`
              : phoneOnline
                ? `BitChord+ Connect — Connecté (${config.roomCode})`
                : `BitChord+ Connect — Aucun appareil connecté (${config.roomCode})`
            : "BitChord+ Connect (désactivé)"
        }
        aria-label="BitChord+ Connect"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
      >
        <MobileCloudIcon
          size={16}
          style={
            isTargetingPhone
              ? { color: "#1ED760" }
              : !config.enabled || !phoneOnline
                ? { color: "var(--text-faint, #888)", opacity: 0.7 }
                : undefined
          }
        />
        <span className={`pro-connect-dot ${dotClass}`} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="pro-popover pro-popover-portal pro-connect-modal"
            role="dialog"
            aria-label="BitChord+ Connect"
            style={{
              position: "fixed",
              left: pos.left,
              bottom: pos.bottom,
              right: "auto",
              width: MODAL_WIDTH,
              zIndex: 250,
            }}
          >
            <div className="pro-connect-header">
              <div className="pro-connect-title-wrap">
                <MobileCloudIcon
                  size={18}
                  style={{
                    color: isTargetingPhone || phoneOnline ? "#1ED760" : "var(--text-faint, #888)",
                    flexShrink: 0,
                  }}
                />
                <div>
                  <div className="pro-connect-title">Appareils Connect</div>
                  <div className="pro-connect-sub" style={{ color: isTargetingPhone || phoneOnline ? "#1ED760" : undefined }}>
                    {config.enabled
                      ? isTargetingPhone
                        ? `Lecture en cours : ${phoneInfo?.name || "Téléphone"}`
                        : `Lecture en cours : ${config.deviceName || getDefaultDeviceName()}`
                      : "BitChord+ Connect désactivé"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="icon-circle-btn"
                style={{ width: 28, height: 28 }}
                aria-label="Fermer"
                onClick={() => setOpen(false)}
              >
                <X size={14} />
              </button>
            </div>

            {config.enabled && (
              <>
                <div
                  className="pro-connect-section"
                  style={{
                    padding: "10px 12px",
                    borderRadius: 14,
                    background: !isTargetingPhone ? "rgba(30,215,96,0.08)" : "rgba(255,255,255,0.04)",
                    border: !isTargetingPhone ? "1px solid rgba(30,215,96,0.35)" : "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  <button
                    type="button"
                    onClick={selectLocalTarget}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      background: "none",
                      border: "none",
                      padding: 0,
                      color: "inherit",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                      <Monitor size={15} style={{ color: !isTargetingPhone ? "#1ED760" : "var(--text-muted)" }} />
                      {config.deviceName || getDefaultDeviceName()}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: !isTargetingPhone ? "#1ED760" : "var(--text-muted)" }}>
                      {!isTargetingPhone ? "Lecture en cours" : "Basculer ici"}
                    </span>
                  </button>
                </div>

                {phoneOnline ? (
                  <div
                    className="pro-connect-section"
                    style={{
                      padding: "10px 12px",
                      borderRadius: 14,
                      background: isTargetingPhone ? "rgba(30,215,96,0.08)" : "rgba(255,255,255,0.04)",
                      border: isTargetingPhone ? "1px solid rgba(30,215,96,0.35)" : "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={selectPhoneTarget}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        background: "none",
                        border: "none",
                        padding: 0,
                        color: "inherit",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                        <Smartphone size={15} style={{ color: isTargetingPhone ? "#1ED760" : "var(--text-muted)" }} />
                        {phoneInfo?.name || "Téléphone BitChord+"}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: isTargetingPhone ? "#1ED760" : "var(--text-muted)" }}>
                        {isTargetingPhone ? "Lecture en cours" : "Basculer ici"}
                      </span>
                    </button>
                  </div>
                ) : peerPcs.length > 0 ? (
                  peerPcs.map((peer) => (
                    <div
                      key={peer.id}
                      className="pro-connect-section"
                      style={{
                        padding: "9px 12px",
                        borderRadius: 14,
                        background: "rgba(255,255,255,0.04)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                        <Monitor size={15} style={{ color: "#1ED760" }} />
                        {peer.name}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#1ED760" }}>En ligne</span>
                    </div>
                  ))
                ) : (
                  <div
                    className="pro-connect-section"
                    style={{
                      padding: "8px 12px",
                      borderRadius: 12,
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid rgba(255,255,255,0.06)",
                      fontSize: 12,
                      color: connectAuthError ? "#ff5c6e" : "var(--text-muted)",
                      textAlign: "center",
                    }}
                  >
                    {connectAuthError
                      ? connectAuthError
                      : !config.firebaseUrl || !config.roomCode
                        ? "Configurez l’URL Firebase et le code de salle dans Paramètres"
                        : `Aucun autre appareil détecté (salle ${config.roomCode})`}
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              className="pill"
              style={{ width: "100%", justifyContent: "center", marginTop: 4 }}
              onClick={() => {
                setOpen(false);
                app.go?.({ page: "settings" });
              }}
            >
              Configurer dans les Paramètres
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export function ConnectSessionsSettings() {
  const { showToast } = useApp();
  const { t } = useI18n();
  const [config, setConfig] = useState(() => loadYtmConnectConfig());
  const [draftEnabled, setDraftEnabled] = useState(config.enabled);
  const [draftRoomCode, setDraftRoomCode] = useState(config.roomCode);
  const [draftDeviceName, setDraftDeviceName] = useState(config.deviceName);
  const [draftFirebaseUrl, setDraftFirebaseUrl] = useState(config.firebaseUrl);
  const [copied, setCopied] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [fbAuth, setFbAuth] = useState(() => loadFirebaseAuth());
  const [fbApiKey, setFbApiKey] = useState(() => loadFirebaseAuth().apiKey);
  const [fbEmail, setFbEmail] = useState(() => loadFirebaseAuth().email);
  const [fbPassword, setFbPassword] = useState("");
  const [fbBusy, setFbBusy] = useState(false);
  const [fbError, setFbError] = useState("");

  useEffect(() => {
    const onAuth = (e) => {
      const next = e?.detail || loadFirebaseAuth();
      setFbAuth(next);
    };
    window.addEventListener("ytm:firebase-auth-changed", onAuth);
    return () => window.removeEventListener("ytm:firebase-auth-changed", onAuth);
  }, []);

  const emitConfigChanged = (next) => {
    try {
      window.dispatchEvent(new CustomEvent("ytm:connect-config-changed", { detail: next }));
    } catch {}
  };

  const handleToggleEnabled = () => {
    const nextVal = !draftEnabled;
    setDraftEnabled(nextVal);
    const saved = saveYtmConnectConfig({
      ...config,
      enabled: nextVal,
      roomCode: draftRoomCode || config.roomCode,
      deviceName: draftDeviceName || config.deviceName,
      firebaseUrl: draftFirebaseUrl || config.firebaseUrl,
    }, true);
    setConfig(saved);
    emitConfigChanged(saved);
    showToast?.(nextVal ? "BitChord+ Connect activé" : "BitChord+ Connect désactivé");
  };

  const handleSaveConnectConfig = (e) => {
    e?.preventDefault();
    const saved = saveYtmConnectConfig({
      ...config,
      enabled: draftEnabled,
      roomCode: draftRoomCode,
      deviceName: draftDeviceName,
      firebaseUrl: draftFirebaseUrl,
    }, true);
    setConfig(saved);
    emitConfigChanged(saved);
    showToast?.(
      saved.enabled
        ? `BitChord+ Connect connecté (${saved.roomCode})`
        : "Paramètres BitChord+ Connect enregistrés",
    );
  };

  const handleCopyCode = () => {
    const code = String(draftRoomCode || config.roomCode || DEFAULT_ROOM_CODE).toUpperCase().trim();
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
    showToast?.(`Code ${code} copié`);
  };

  const handleRegenCode = () => {
    setDraftRoomCode(generateYtmConnectRoomCode());
  };

  const loadSessions = useCallback(async (cfg = config) => {
    const base = String(cfg?.firebaseUrl || DEFAULT_FIREBASE_URL).replace(/\/+$/, "");
    const room = encodeURIComponent(String(cfg?.roomCode || DEFAULT_ROOM_CODE).toUpperCase());
    if (!base || !room) {
      setSessions([]);
      return;
    }
    setLoading(true);
    try {
      const [pcUrl, phoneUrl] = await Promise.all([
        withFirebaseAuthUrl(`${base}/rooms/${room}/pcList.json`),
        withFirebaseAuthUrl(`${base}/rooms/${room}/phone/info.json`),
      ]);
      const [rPc, rPhone] = await Promise.all([fetch(pcUrl), fetch(phoneUrl)]);
      if (rPc.status === 401 || rPc.status === 403 || rPhone.status === 401 || rPhone.status === 403) {
        const code = rPc.status === 401 || rPc.status === 403 ? rPc.status : rPhone.status;
        setFbError(`Accès Firebase refusé (HTTP ${code}) : connectez-vous ci-dessous ou vérifiez vos règles RTDB`);
        setSessions([]);
        return;
      }
      const [pcRes, phoneRes] = await Promise.all([
        rPc.ok ? rPc.json().catch(() => null) : null,
        rPhone.ok ? rPhone.json().catch(() => null) : null,
      ]);
      const now = getServerNow();
      const list = [];
      if (pcRes && typeof pcRes === "object") {
        for (const [id, info] of Object.entries(pcRes)) {
          if (!info || typeof info !== "object") continue;
          const ping = Number(info.lastPing || 0);
          const online = Boolean(
            info.online && (id === cfg.deviceId || !serverClockCalibrated || Math.abs(now - ping) < 75000),
          );
          list.push({
            id,
            kind: "pc",
            name: String(info.name || "Ordinateur"),
            platform: String(info.platform || "windows"),
            online,
            lastPing: ping,
            isCurrent: id === cfg.deviceId,
          });
        }
      }
      if (phoneRes && typeof phoneRes === "object" && (phoneRes.name || phoneRes.lastPing)) {
        const ping = Number(phoneRes.lastPing || 0);
        const online = Boolean(phoneRes.online && (!serverClockCalibrated || Math.abs(now - ping) < 75000));
        list.push({
          id: "phone",
          kind: "phone",
          name: String(phoneRes.name || "Téléphone BitChord+"),
          platform: "android",
          online,
          lastPing: ping,
          isCurrent: false,
        });
      }
      list.sort((a, b) => Number(b.online) - Number(a.online) || (b.lastPing - a.lastPing));
      setSessions(list);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    loadSessions(config);
  }, [loadSessions]);

  const removeSession = async (session) => {
    const base = String(config.firebaseUrl || DEFAULT_FIREBASE_URL).replace(/\/+$/, "");
    const room = encodeURIComponent(String(config.roomCode || DEFAULT_ROOM_CODE).toUpperCase());
    setDeletingId(session.id);
    try {
      const path =
        session.kind === "phone"
          ? `rooms/${room}/phone/info.json`
          : `rooms/${room}/pcList/${encodeURIComponent(session.id)}.json`;
      const delUrl = await withFirebaseAuthUrl(`${base}/${path}`);
      await fetch(delUrl, { method: "DELETE" });
      setSessions((prev) => prev.filter((s) => !(s.kind === session.kind && s.id === session.id)));
      showToast(`Session « ${session.name} » supprimée`);
    } catch {
      showToast("Impossible de supprimer cette session");
    } finally {
      setDeletingId(null);
    }
  };

  const resetRoomCode = () => {
    const nextCode = generateYtmConnectRoomCode();
    const saved = saveYtmConnectConfig({ ...config, roomCode: nextCode });
    setConfig(saved);
    showToast(`Nouveau code de salle : ${nextCode} (rechargez pour appliquer)`);
  };

  const toggleAutoConnect = () => {
    const nextVal = config.autoConnect === false;
    const saved = saveYtmConnectConfig({ ...config, autoConnect: nextVal });
    setConfig(saved);
    showToast(nextVal ? "Connexion automatique activée" : "Connexion automatique désactivée");
  };

  return (
    <div className="settings-group">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
        <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
          <MobileCloudIcon size={18} style={{ color: "var(--accent)" }} />
          {t("connect_sessions_title")}
          <span className="profile-badge">{config.roomCode}</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="pill" onClick={() => loadSessions(config)} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            {t("connect_refresh")}
          </button>
          <button type="button" className="pill" onClick={resetRoomCode}>
            {t("connect_new_code")}
          </button>
        </div>
      </div>
      <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 12 }}>
        {t("connect_sessions_desc")}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 12px",
          borderRadius: 12,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          marginBottom: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t("connect_enable")}</div>
          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>
            {t("connect_enable_desc")}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draftEnabled}
          className={`pro-connect-switch${draftEnabled ? " is-on" : ""}`}
          onClick={handleToggleEnabled}
          aria-label={t("connect_enable")}
        >
          <span className="pro-connect-switch-track">
            <span className="pro-connect-switch-thumb" />
          </span>
        </button>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 12px",
          borderRadius: 12,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          marginBottom: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Inclure l’URL Firebase dans le QR BitChord+ Play</div>
          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>
            Chiffre l’URL Firebase avec le code à 8 caractères : le site ne la débloque qu’après saisie du bon code
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.includeFirebaseUrlInPlayQr !== false}
          className={`pro-connect-switch${config.includeFirebaseUrlInPlayQr !== false ? " is-on" : ""}`}
          onClick={() => {
            const nextVal = config.includeFirebaseUrlInPlayQr === false;
            const saved = saveYtmConnectConfig({ ...config, includeFirebaseUrlInPlayQr: nextVal });
            setConfig(saved);
            emitConfigChanged(saved);
            showToast?.(nextVal ? "URL Firebase incluse et chiffrée dans le QR" : "URL Firebase retirée du QR");
          }}
        >
          <span className="pro-connect-switch-track">
            <span className="pro-connect-switch-thumb" />
          </span>
        </button>
      </div>

      <form onSubmit={handleSaveConnectConfig} className="pro-connect-form" style={{ marginBottom: 12 }}>
        <div className="pro-connect-section">
          <label className="pro-field-label" htmlFor="ytm-settings-room-input">
            {t("connect_room_label")}
          </label>
          <div className="pro-connect-code-box">
            <input
              id="ytm-settings-room-input"
              type="text"
              className="pro-connect-code-input"
              value={draftRoomCode}
              maxLength={24}
              spellCheck={false}
              placeholder="BCP-XXXX"
              onChange={(e) => setDraftRoomCode(e.target.value.toUpperCase())}
            />
            <button
              type="button"
              className="pro-connect-icon-btn"
              title="Copier le code"
              aria-label="Copier le code"
              onClick={handleCopyCode}
            >
              {copied ? <Check size={14} style={{ color: "#22c55e" }} /> : <Copy size={14} />}
            </button>
            <button
              type="button"
              className="pro-connect-icon-btn"
              title="Générer un code aléatoire"
              aria-label="Générer un nouveau code"
              onClick={handleRegenCode}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        <div className="pro-connect-section">
          <label className="pro-field-label" htmlFor="ytm-settings-device-input">
            {t("connect_device_label")}
          </label>
          <input
            id="ytm-settings-device-input"
            type="text"
            className="pro-input"
            value={draftDeviceName}
            placeholder={getDefaultDeviceName()}
            onChange={(e) => setDraftDeviceName(e.target.value)}
          />
        </div>

        <details className="pro-connect-advanced">
          <summary className="pro-connect-advanced-summary">
            <span>{t("connect_firebase_adv")}</span>
            <ChevronDown size={14} />
          </summary>
          <div className="pro-connect-advanced-body">
            <label className="pro-field-label" htmlFor="ytm-settings-url-input">
              {t("connect_firebase_url")}
            </label>
            <input
              id="ytm-settings-url-input"
              type="url"
              className="pro-input"
              value={draftFirebaseUrl}
              placeholder={DEFAULT_FIREBASE_URL}
              onChange={(e) => setDraftFirebaseUrl(e.target.value)}
            />
          </div>
        </details>

        <button type="submit" className="pill primary pro-connect-save-btn">
          {t("connect_save_btn")}
        </button>
      </form>

      <div
        style={{
          padding: "12px 14px",
          borderRadius: 12,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, display: "flex", alignItems: "center", gap: 7 }}>
            <KeyRound size={15} style={{ color: "var(--accent)" }} />
            {t("fb_auth_title")}
          </div>
          {fbAuth?.idToken || fbAuth?.refreshToken ? (
            <span className="profile-badge" style={{ background: "rgba(34,197,94,0.16)", color: "#4ade80" }}>
              {t("fb_auth_connected")}{fbAuth.email ? ` · ${fbAuth.email}` : ""}
            </span>
          ) : (
            <span className="profile-badge">{t("fb_auth_disconnected")}</span>
          )}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-faint)", marginBottom: 10 }}>
          {t("fb_auth_desc")}
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <input
            type="url"
            className="pro-input"
            value={draftFirebaseUrl}
            placeholder="URL Firebase RTDB (https://...-default-rtdb.firebaseio.com)"
            onChange={(e) => setDraftFirebaseUrl(e.target.value)}
            disabled={fbBusy}
          />
          <input
            type="text"
            className="pro-input"
            value={fbApiKey}
            placeholder="Firebase Web API Key (ex: AIzaSy...)"
            onChange={(e) => setFbApiKey(e.target.value)}
            disabled={fbBusy}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <input
              type="email"
              className="pro-input"
              value={fbEmail}
              placeholder="Email Firebase"
              onChange={(e) => setFbEmail(e.target.value)}
              disabled={fbBusy}
            />
            <input
              type="password"
              className="pro-input"
              value={fbPassword}
              placeholder={t("fb_auth_password")}
              onChange={(e) => setFbPassword(e.target.value)}
              disabled={fbBusy}
            />
          </div>
          {fbError ? (
            <div style={{ fontSize: 12, color: "#ff5c6e" }}>{fbError}</div>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="pill primary"
              disabled={fbBusy}
              onClick={async () => {
                setFbBusy(true);
                setFbError("");
                try {
                  const cleanUrl = String(draftFirebaseUrl || "").trim().replace(/\/+$/, "");
                  let activeCfg = config;
                  const nextRoom = String(draftRoomCode || config.roomCode || "").toUpperCase().trim();
                  const nextDev = String(draftDeviceName || config.deviceName || "").trim();
                  const nextUrl = cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : config.firebaseUrl;
                  if (
                    nextUrl !== config.firebaseUrl ||
                    nextRoom !== config.roomCode ||
                    nextDev !== config.deviceName ||
                    !config.enabled
                  ) {
                    activeCfg = saveYtmConnectConfig(
                      { ...config, enabled: true, roomCode: nextRoom, deviceName: nextDev, firebaseUrl: nextUrl },
                      true,
                    );
                    setConfig(activeCfg);
                    emitConfigChanged(activeCfg);
                  }
                  const next = await signInFirebase(fbApiKey, fbEmail, fbPassword);
                  setFbAuth(next);
                  setFbPassword("");
                  loadSessions(activeCfg);
                  showToast?.(`${t("fb_auth_connected")} (${next.email})`);
                } catch (err) {
                  setFbError(err?.message || "Échec de connexion");
                } finally {
                  setFbBusy(false);
                }
              }}
            >
              {fbBusy ? t("fb_auth_signing_in") : t("fb_auth_signin")}
            </button>
            <button
              type="button"
              className="pill"
              disabled={fbBusy}
              onClick={async () => {
                setFbBusy(true);
                setFbError("");
                try {
                  const cleanUrl = String(draftFirebaseUrl || "").trim().replace(/\/+$/, "");
                  let activeCfg = config;
                  const nextRoom = String(draftRoomCode || config.roomCode || "").toUpperCase().trim();
                  const nextDev = String(draftDeviceName || config.deviceName || "").trim();
                  const nextUrl = cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : config.firebaseUrl;
                  if (
                    nextUrl !== config.firebaseUrl ||
                    nextRoom !== config.roomCode ||
                    nextDev !== config.deviceName ||
                    !config.enabled
                  ) {
                    activeCfg = saveYtmConnectConfig(
                      { ...config, enabled: true, roomCode: nextRoom, deviceName: nextDev, firebaseUrl: nextUrl },
                      true,
                    );
                    setConfig(activeCfg);
                    emitConfigChanged(activeCfg);
                  }
                  const next = await signUpFirebase(fbApiKey, fbEmail, fbPassword);
                  setFbAuth(next);
                  setFbPassword("");
                  loadSessions(activeCfg);
                  showToast?.(`${t("fb_auth_connected")} (${next.email})`);
                } catch (err) {
                  setFbError(err?.message || "Erreur lors de la création");
                } finally {
                  setFbBusy(false);
                }
              }}
            >
              {t("fb_auth_signup")}
            </button>
            {fbAuth?.idToken || fbAuth?.refreshToken ? (
              <button
                type="button"
                className="pill"
                style={{ color: "#ff5c6e" }}
                disabled={fbBusy}
                onClick={() => {
                  const next = signOutFirebase();
                  setFbAuth(next);
                  setFbError("");
                  showToast?.(t("fb_auth_disconnected"));
                }}
              >
                <LogOut size={13} />
                {t("fb_auth_signout")}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 12px",
          borderRadius: 12,
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          marginBottom: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t("connect_autoconnect")}</div>
          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>
            {t("connect_autoconnect_desc")}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.autoConnect !== false}
          className={`pro-connect-switch${config.autoConnect !== false ? " is-on" : ""}`}
          onClick={toggleAutoConnect}
          aria-label="Connexion automatique"
        >
          <span className="pro-connect-switch-track">
            <span className="pro-connect-switch-thumb" />
          </span>
        </button>
      </div>

      {sessions.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--text-faint)", padding: "8px 0" }}>
          {loading ? "Chargement des sessions…" : "Aucune session détectée dans cette salle."}
        </div>
      ) : (
        <div className="connect-sessions-list">
          {sessions.map((s) => (
            <div key={`${s.kind}-${s.id}`} className="connect-session-row">
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span className={`connect-session-dot${s.online ? " is-online" : ""}`} />
                {s.kind === "phone" ? <Smartphone size={16} /> : <Monitor size={16} />}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <span>{s.name}</span>
                    {s.isCurrent && <span className="profile-badge">Cet appareil</span>}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-faint)" }}>
                    {s.online ? "En ligne" : "Hors ligne"}
                    {s.lastPing > 0 ? ` · Vu à ${new Date(s.lastPing).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : ""}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="pill"
                style={{ color: "#ff5c6e", padding: "5px 10px", fontSize: 12.5 }}
                disabled={deletingId === s.id}
                onClick={() => removeSession(s)}
                title={`Supprimer ${s.name}`}
              >
                <Trash2 size={13} />
                Supprimer
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default YTMConnectButton;
