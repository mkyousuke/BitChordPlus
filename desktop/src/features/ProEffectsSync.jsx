import { useEffect, useRef } from "react";
import { audioEngine } from "../core/audio-pro.js";
import { useApp } from "../core/app-context.js";
import {
  pushRecentPlay,
  stampLibraryPlayRecency,
  startFirebaseLibrarySync,
  stopFirebaseLibrarySync,
} from "./FirebaseLibrarySync.js";

export function ProEffectsSync() {
  const {
    currentTrack,
    playback,
    localCurrentTrack,
    localPlayback,
    localQueue,
    localQueueIndex,
    queue,
    queueIndex,
    getPlaybackTimeSec,
    customTheme,
    accentColor,
    sponsorBlock,
    lyricsSources,
    selectedLyricsIdx,
    setActiveLyricText,
    route,
  } = useApp();

  // Only count truly LOCAL playback on this computer for Replay & Last.fm (never phone mirror!)
  const trackedTrack = localCurrentTrack !== undefined ? localCurrentTrack : currentTrack;
  const trackedPlayback = localPlayback !== undefined ? localPlayback : playback;
  const trackedQueue = localQueue !== undefined ? localQueue : queue;
  const trackedQueueIndex = localQueueIndex !== undefined ? localQueueIndex : queueIndex;

  const sessionRef = useRef({
    track: null,
    startedAtUnix: 0,
    listenedSec: 0,
    lastTickMs: 0,
    scrobbled: false,
    statsSent: false,
  });
  const lastRpcSentRef = useRef({ key: "", at: 0 });
  const lastLyricRef = useRef("");
  const queueCtxRef = useRef({ queue: trackedQueue, queueIndex: trackedQueueIndex });
  queueCtxRef.current = { queue: trackedQueue, queueIndex: trackedQueueIndex };

  // 1. Apply Custom Theme Studio CSS vars on :root
  useEffect(() => {
    const root = document.documentElement;
    if (!customTheme) return;
    root.style.setProperty("--glass-mult", String(customTheme.glassMult ?? 1));
    root.style.setProperty("--card-radius", `${customTheme.cardRadius ?? 10}px`);
    root.style.setProperty("--pro-blur-mult", String(customTheme.blurMult ?? 1));
    const effective = customTheme.autoCoverAccent
      ? accentColor
      : customTheme.customAccent || accentColor;
    if (effective) {
      root.style.setProperty("--accent", effective);
    }
  }, [customTheme, accentColor]);

  useEffect(() => {
    startFirebaseLibrarySync();
    return () => stopFirebaseLibrarySync();
  }, []);

  // 2a. Track change: prefetch next, Last.fm Now Playing, Stats flush
  useEffect(() => {
    const prev = sessionRef.current;
    if (prev.track && !prev.statsSent && prev.listenedSec >= 10) {
      prev.statsSent = true;
      fetch("/api/stats/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          track: prev.track,
          listenedSec: prev.listenedSec,
          completed: true,
        }),
      }).catch(() => {});
    }

    if (!trackedTrack) {
      sessionRef.current = {
        track: null,
        startedAtUnix: 0,
        listenedSec: 0,
        lastTickMs: performance.now(),
        scrobbled: false,
        statsSent: false,
      };
      return;
    }

    sessionRef.current = {
      track: trackedTrack,
      startedAtUnix: Math.floor(Date.now() / 1000),
      listenedSec: 0,
      lastTickMs: performance.now(),
      scrobbled: false,
      statsSent: false,
    };

    // Prefetch next 2 tracks
    const { queue: q, queueIndex: qIdx } = queueCtxRef.current;
    const upcomingIds = q
      .slice(qIdx + 1, qIdx + 3)
      .map((t) => t?.id)
      .filter(Boolean);
    if (upcomingIds.length > 0) {
      audioEngine.prefetchNext(upcomingIds);
    }

    // Last.fm now-playing
    fetch("/api/lastfm/now-playing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ track: trackedTrack }),
    }).catch(() => {});

    // Real-time Firebase library recency & recent plays sync (ONLY on playback, never on page visit)
    const activePl = route?.page === "playlist" ? route.id : "";
    stampLibraryPlayRecency(trackedTrack, activePl);
    pushRecentPlay(trackedTrack, activePl);
  }, [trackedTrack?.id]);

  // 2b. SponsorBlock fetch (isolated from listening session metrics)
  useEffect(() => {
    if (!currentTrack?.id || !sponsorBlock?.enabled) {
      audioEngine.setSkipSegments([]);
      return;
    }
    let cancelled = false;
    const cats = (sponsorBlock.categories || ["music_offtopic", "intro", "outro"]).join(",");
    fetch(`/api/sponsorblock/${encodeURIComponent(currentTrack.id)}?categories=${encodeURIComponent(cats)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d?.segments)) {
          audioEngine.setSkipSegments(d.segments);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, sponsorBlock?.enabled, sponsorBlock?.categories?.join(",")]);

  // 3. Flush stats on page unload if user listened >= 10s
  useEffect(() => {
    const flush = () => {
      const s = sessionRef.current;
      if (s.track && !s.statsSent && s.listenedSec >= 10) {
        s.statsSent = true;
        navigator.sendBeacon?.(
          "/api/stats/record",
          new Blob(
            [
              JSON.stringify({
                track: s.track,
                listenedSec: s.listenedSec,
                completed: false,
              }),
            ],
            { type: "application/json" },
          ),
        );
      }
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, []);

  // 4. Periodic listener for listening time, Last.fm scrobble threshold, and active lyric text for PiP
  useEffect(() => {
    const id = setInterval(() => {
      const s = sessionRef.current;
      const now = performance.now();
      if (trackedPlayback?.playing && s.track) {
        const dt = Math.max(0, (now - s.lastTickMs) / 1000);
        if (dt < 5) s.listenedSec += dt;

        const dur = trackedPlayback.duration || s.track.duration || 180;
        const threshold = Math.min(240, Math.max(30, dur * 0.5));
        if (!s.scrobbled && dur >= 30 && s.listenedSec >= threshold) {
          s.scrobbled = true;
          fetch("/api/lastfm/scrobble", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              track: s.track,
              timestamp: s.startedAtUnix || Math.floor(Date.now() / 1000),
            }),
          }).catch(() => {});
        }
      }
      s.lastTickMs = now;

      // Update active lyric line for Mini-Player PiP only when changed
      const src = lyricsSources?.[selectedLyricsIdx];
      let nextLine = "";
      if (src && src.sync !== "unsynced" && Array.isArray(src.lines)) {
        const ms = (getPlaybackTimeSec ? getPlaybackTimeSec() : audioEngine.getSmoothTimeSec()) * 1000;
        for (const l of src.lines) {
          if (l.start <= ms && l.text?.trim()) nextLine = l.text.trim();
          else if (l.start > ms) break;
        }
      }
      if (nextLine !== lastLyricRef.current) {
        lastLyricRef.current = nextLine;
        setActiveLyricText?.(nextLine);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [trackedPlayback?.playing, trackedPlayback?.duration, lyricsSources, selectedLyricsIdx, setActiveLyricText, getPlaybackTimeSec]);

  // 5. Sync Discord Rich Presence cleanly (throttled on position jumps)
  useEffect(() => {
    const posBucket = Math.floor((playback.position || 0) / 5);
    const key = `${currentTrack?.id || ""}:${playback.playing ? 1 : 0}:${posBucket}`;
    const now = Date.now();
    if (lastRpcSentRef.current.key === key && now - lastRpcSentRef.current.at < 4000) {
      return;
    }
    lastRpcSentRef.current = { key, at: now };

    if (!currentTrack || !playback.playing) {
      fetch("/api/rpc/clear", { method: "POST" }).catch(() => {});
      return;
    }

    fetch("/api/rpc/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        track: currentTrack,
        playing: playback.playing,
        positionSec: audioEngine.getSmoothTimeSec(),
        durationSec: playback.duration || currentTrack.duration || 0,
      }),
    }).catch(() => {});
  }, [currentTrack?.id, playback.playing, Math.floor((playback.position || 0) / 5), playback.duration]);

  return null;
}
