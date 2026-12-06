import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { formatArtists, formatTime } from "../core/app-context.js";
import { audioEngine } from "../core/audio-pro.js";

const CANVAS_CHANGE_EVENT = "bitchord:spotify-canvas-changed";
const DEFAULT_STATUS = {
  enabled: true,
  configured: false,
  connected: false,
  showInFullscreen: true,
  showInDrawer: true,
  lastError: null,
};

const trackResultCache = new Map();
const statusSubscribers = new Set();
let sharedStatus = DEFAULT_STATUS;
let statusLoadedOnce = false;
let statusFetchPromise = null;

function setSharedStatus(next) {
  sharedStatus = { ...DEFAULT_STATUS, ...(next || {}) };
  statusLoadedOnce = true;
  for (const fn of statusSubscribers) fn(sharedStatus);
}

async function fetchStatusOnce(force = false) {
  if (!force && statusLoadedOnce) return sharedStatus;
  if (statusFetchPromise && !force) return statusFetchPromise;

  statusFetchPromise = fetch("/api/spotify-canvas/status")
    .then((r) => (r.ok ? r.json() : DEFAULT_STATUS))
    .then((data) => {
      setSharedStatus(data);
      return sharedStatus;
    })
    .catch(() => sharedStatus)
    .finally(() => {
      statusFetchPromise = null;
    });

  return statusFetchPromise;
}

export function notifySpotifyCanvasConfigChanged(nextStatus = null) {
  trackResultCache.clear();
  if (nextStatus && typeof nextStatus === "object") {
    setSharedStatus(nextStatus);
  } else {
    statusLoadedOnce = false;
    fetchStatusOnce(true).catch(() => {});
  }
  window.dispatchEvent(new CustomEvent(CANVAS_CHANGE_EVENT));
}

export function useSpotifyCanvas(track, { surface = "fullscreen", active = true } = {}) {
  const [status, setStatus] = useState(() => sharedStatus);
  const [configEpoch, setConfigEpoch] = useState(0);
  const [state, setState] = useState({
    trackKey: "",
    loading: false,
    found: false,
    canvasUrl: null,
    mediaUrl: null,
  });

  useEffect(() => {
    statusSubscribers.add(setStatus);
    fetchStatusOnce(false).catch(() => {});
    const onChanged = () => {
      fetchStatusOnce(false).catch(() => {});
      setConfigEpoch((n) => n + 1);
    };
    window.addEventListener(CANVAS_CHANGE_EVENT, onChanged);
    return () => {
      statusSubscribers.delete(setStatus);
      window.removeEventListener(CANVAS_CHANGE_EVENT, onChanged);
    };
  }, []);

  const surfaceEnabled =
    surface === "drawer" ? status.showInDrawer !== false : status.showInFullscreen !== false;
  const shouldFetch = Boolean(
    active && track?.title && status.enabled && status.configured && surfaceEnabled,
  );

  const artistStr = formatArtists(track?.artists);
  const trackKey = track?.id ? `${track.id}` : track?.title ? `${track.title}::${artistStr}` : "";

  useEffect(() => {
    if (!shouldFetch || !trackKey) {
      setState({
        trackKey,
        loading: false,
        found: false,
        canvasUrl: null,
        mediaUrl: null,
      });
      return;
    }

    const cached = trackResultCache.get(trackKey);
    if (cached) {
      setState({
        trackKey,
        loading: false,
        found: Boolean(cached.found && cached.mediaUrl),
        canvasUrl: cached.canvasUrl || null,
        mediaUrl: cached.mediaUrl || null,
      });
      return;
    }

    const controller = new AbortController();
    setState((prev) => ({
      trackKey,
      loading: true,
      found: false,
      canvasUrl: null,
      mediaUrl: prev.trackKey === trackKey ? prev.mediaUrl : null,
    }));

    const params = new URLSearchParams({
      videoId: track?.id || "",
      title: track?.title || "",
      artist: artistStr,
    });
    if (track?.album?.name) params.set("album", track.album.name);

    fetch(`/api/spotify-canvas/track?${params.toString()}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        const found = Boolean(json?.found && json?.mediaUrl);
        trackResultCache.set(trackKey, {
          found,
          canvasUrl: json?.canvasUrl || null,
          mediaUrl: json?.mediaUrl || null,
        });
        if (trackResultCache.size > 160) {
          const oldest = trackResultCache.keys().next().value;
          if (oldest) trackResultCache.delete(oldest);
        }
        setState({
          trackKey,
          loading: false,
          found,
          canvasUrl: json?.canvasUrl || null,
          mediaUrl: json?.mediaUrl || null,
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState({
          trackKey,
          loading: false,
          found: false,
          canvasUrl: null,
          mediaUrl: null,
        });
      });

    return () => {
      controller.abort();
    };
  }, [shouldFetch, trackKey, track?.title, artistStr, track?.album?.name, configEpoch]);

  return {
    status,
    shouldShow: shouldFetch,
    loading: state.trackKey === trackKey ? state.loading : false,
    hasCanvas: shouldFetch && state.trackKey === trackKey && state.found && Boolean(state.mediaUrl),
    canvasUrl: state.trackKey === trackKey ? state.canvasUrl : null,
    mediaUrl: state.trackKey === trackKey ? state.mediaUrl : null,
  };
}

let sharedSampleCanvas = null;

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function extractColorProfile(sourceEl, sourceW, sourceH, { includeDataUrl = false } = {}) {
  if (!sourceEl || !sourceW || !sourceH || typeof document === "undefined") return null;
  const cw = 48;
  const ch = 64;
  try {
    if (!sharedSampleCanvas) {
      sharedSampleCanvas = document.createElement("canvas");
    }
    sharedSampleCanvas.width = cw;
    sharedSampleCanvas.height = ch;
    const ctx = sharedSampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(sourceEl, 0, 0, cw, ch);
    const pixels = ctx.getImageData(0, 0, cw, ch).data;

    let accR = 0;
    let accG = 0;
    let accB = 0;
    let accW = 0;

    let rawR = 0;
    let rawG = 0;
    let rawB = 0;
    let rawW = 0;

    let edgeR = 0;
    let edgeG = 0;
    let edgeB = 0;
    let edgeW = 0;

    let leftR = 0;
    let leftG = 0;
    let leftB = 0;
    let leftW = 0;

    const rightEdgeStart = Math.floor(cw * 0.72);
    const leftEdgeEnd = Math.ceil(cw * 0.28);

    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        const idx = (y * cw + x) * 4;
        const a = pixels[idx + 3];
        if (a < 120) continue;
        const r = pixels[idx];
        const g = pixels[idx + 1];
        const b = pixels[idx + 2];

        rawR += r;
        rawG += g;
        rawB += b;
        rawW += 1;

        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        const lum = (r * 299 + g * 587 + b * 114) / 1000;

        if (lum >= 14 && lum <= 245) {
          const w = 0.25 + sat * 1.9;
          accR += r * w;
          accG += g * w;
          accB += b * w;
          accW += w;
        }

        if (x >= rightEdgeStart) {
          const ew = 0.55 + sat * 0.9;
          edgeR += r * ew;
          edgeG += g * ew;
          edgeB += b * ew;
          edgeW += ew;
        }

        if (x <= leftEdgeEnd) {
          const lw = 0.55 + sat * 0.9;
          leftR += r * lw;
          leftG += g * lw;
          leftB += b * lw;
          leftW += lw;
        }
      }
    }

    if (rawW === 0) return null;

    const r = accW > 0 ? clampByte(accR / accW) : clampByte(rawR / rawW);
    const g = accW > 0 ? clampByte(accG / accW) : clampByte(rawG / rawW);
    const b = accW > 0 ? clampByte(accB / accW) : clampByte(rawB / rawW);

    const er = edgeW > 0 ? clampByte(edgeR / edgeW) : r;
    const eg = edgeW > 0 ? clampByte(edgeG / edgeW) : g;
    const eb = edgeW > 0 ? clampByte(edgeB / edgeW) : b;

    const ler = leftW > 0 ? clampByte(leftR / leftW) : er;
    const leg = leftW > 0 ? clampByte(leftG / leftW) : eg;
    const leb = leftW > 0 ? clampByte(leftB / leftW) : eb;

    return {
      r,
      g,
      b,
      er,
      eg,
      eb,
      ler,
      leg,
      leb,
      accentColor: `rgb(${r}, ${g}, ${b})`,
      edgeColor: `rgb(${er}, ${eg}, ${eb})`,
      leftEdgeColor: `rgb(${ler}, ${leg}, ${leb})`,
      dataUrl: includeDataUrl ? sharedSampleCanvas.toDataURL("image/jpeg", 0.74) : null,
    };
  } catch {
    return null;
  }
}

const videoResolveTrackCache = new Map();
const videoModeSubscribers = new Set();
let sharedVideoModeTrackId = "";

function setSharedVideoModeTrackId(nextTrackId) {
  sharedVideoModeTrackId = String(nextTrackId || "");
  for (const fn of videoModeSubscribers) fn(sharedVideoModeTrackId);
}

export function useTrackVideo(track, { active = true, autoPlayVideos = true } = {}) {
  const [activeVideoTrackId, setActiveVideoTrackId] = useState(() => sharedVideoModeTrackId);
  const manualAudioOverrideRef = useRef("");
  const [state, setState] = useState({
    trackKey: "",
    loading: false,
    hasVideo: false,
    videoId: null,
    durationSec: 0,
    qualities: [],
  });

  useEffect(() => {
    videoModeSubscribers.add(setActiveVideoTrackId);
    return () => {
      videoModeSubscribers.delete(setActiveVideoTrackId);
    };
  }, []);

  const artistStr = formatArtists(track?.artists);
  const trackKey = track?.id ? `${track.id}` : "";
  const isNativeVideoTrack = Boolean(
    track?.musicVideo ||
      track?.isVideo ||
      track?.videoType === "MUSIC_VIDEO_TYPE_OMV" ||
      track?.videoType === "MUSIC_VIDEO_TYPE_UGC",
  );

  useEffect(() => {
    if (trackKey && sharedVideoModeTrackId && sharedVideoModeTrackId !== trackKey) {
      setSharedVideoModeTrackId("");
    }
    if (manualAudioOverrideRef.current && manualAudioOverrideRef.current !== trackKey) {
      manualAudioOverrideRef.current = "";
    }
  }, [trackKey]);

  useEffect(() => {
    if (!active || !trackKey || !track?.title) {
      return;
    }

    const cached = videoResolveTrackCache.get(trackKey);
    if (cached) {
      setState({
        trackKey,
        loading: false,
        hasVideo: Boolean(cached.hasVideo && cached.videoId),
        videoId: cached.videoId || null,
        durationSec: Number(cached.durationSec || 0),
        qualities: Array.isArray(cached.qualities) ? cached.qualities : [],
      });
      return;
    }

    const controller = new AbortController();
    setState({
      trackKey,
      loading: true,
      hasVideo: false,
      videoId: null,
      durationSec: 0,
      qualities: [],
    });

    const params = new URLSearchParams({
      videoId: track.id || "",
      title: track.title || "",
      artist: artistStr,
    });
    if (track.omvVideoId) params.set("omvVideoId", track.omvVideoId);
    if (track.musicVideo) params.set("musicVideo", "1");

    fetch(`/api/video/resolve?${params.toString()}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        const entry = {
          hasVideo: Boolean(json?.hasVideo && json?.videoId),
          videoId: json?.videoId || null,
          durationSec: Number(json?.durationSec || 0),
          qualities: Array.isArray(json?.qualities) ? json.qualities : [],
        };
        videoResolveTrackCache.set(trackKey, entry);
        if (videoResolveTrackCache.size > 140) {
          const oldest = videoResolveTrackCache.keys().next().value;
          if (oldest) videoResolveTrackCache.delete(oldest);
        }
        setState({
          trackKey,
          loading: false,
          ...entry,
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState({
          trackKey,
          loading: false,
          hasVideo: false,
          videoId: null,
          durationSec: 0,
          qualities: [],
        });
      });

    return () => {
      controller.abort();
    };
  }, [active, trackKey, track?.title, artistStr, track?.omvVideoId, track?.musicVideo]);

  const isCurrent = state.trackKey === trackKey;
  const hasVideo = Boolean(isCurrent && state.hasVideo && state.videoId);
  const videoId = isCurrent ? state.videoId : null;
  const durationSec = isCurrent ? state.durationSec : 0;
  const qualities = isCurrent ? state.qualities : [];
  const isVideoMode = Boolean(trackKey && activeVideoTrackId === trackKey && hasVideo);

  useEffect(() => {
    if (
      autoPlayVideos &&
      active &&
      isNativeVideoTrack &&
      trackKey &&
      hasVideo &&
      videoId &&
      sharedVideoModeTrackId !== trackKey &&
      manualAudioOverrideRef.current !== trackKey
    ) {
      setSharedVideoModeTrackId(trackKey);
    }
  }, [autoPlayVideos, active, isNativeVideoTrack, trackKey, hasVideo, videoId]);

  const toggleVideoMode = async () => {
    if (!trackKey || !hasVideo || !videoId) return false;
    const nextOn = !isVideoMode;
    if (nextOn) {
      manualAudioOverrideRef.current = "";
      const ok = await audioEngine.switchActiveMediaId(videoId, {
        preservePosition: true,
        expectedDurationSec: durationSec || track?.duration || 0,
      });
      if (ok !== false) {
        setSharedVideoModeTrackId(trackKey);
      }
    } else {
      manualAudioOverrideRef.current = trackKey;
      setSharedVideoModeTrackId("");
      await audioEngine.switchActiveMediaId(track.id, {
        preservePosition: true,
        expectedDurationSec: track?.duration || 0,
      });
    }
    return nextOn;
  };

  const exitVideoMode = async () => {
    if (!trackKey) return;
    manualAudioOverrideRef.current = trackKey;
    setSharedVideoModeTrackId("");
    if (track?.id) {
      await audioEngine.switchActiveMediaId(track.id, {
        preservePosition: true,
        expectedDurationSec: track?.duration || 0,
      }).catch(() => {});
    }
  };

  return {
    loading: isCurrent ? state.loading : false,
    hasVideo,
    videoId,
    durationSec,
    qualities,
    isVideoMode,
    toggleVideoMode,
    exitVideoMode,
  };
}

export function sampleImageColors(imgEl) {
  if (!imgEl) return null;
  const w = imgEl.naturalWidth || imgEl.width || 0;
  const h = imgEl.naturalHeight || imgEl.height || 0;
  return extractColorProfile(imgEl, w, h, { includeDataUrl: false });
}

export function SpotifyCanvasVideo({
  mediaUrl,
  playing = true,
  visible = true,
  className = "",
  onReady,
  onError,
  onSampleFrame,
}) {
  const videoRef = useRef(null);
  const sampleCbRef = useRef(onSampleFrame);
  sampleCbRef.current = onSampleFrame;
  const lastSampleRef = useRef(null);
  const [loadedUrl, setLoadedUrl] = useState("");
  const [failedUrl, setFailedUrl] = useState("");

  useEffect(() => {
    lastSampleRef.current = null;
  }, [mediaUrl]);

  const emitFrameSample = () => {
    const cb = sampleCbRef.current;
    const el = videoRef.current;
    if (!cb || !el || !el.videoWidth || !el.videoHeight) return;
    const profile = extractColorProfile(el, el.videoWidth, el.videoHeight, {
      includeDataUrl: true,
    });
    if (!profile) return;
    const prev = lastSampleRef.current;
    const accentShift = prev
      ? Math.hypot(profile.r - prev.r, profile.g - prev.g, profile.b - prev.b)
      : Infinity;
    const edgeShift = prev
      ? Math.hypot(profile.er - prev.er, profile.eg - prev.eg, profile.eb - prev.eb)
      : Infinity;
    if (!prev || accentShift > 22 || edgeShift > 24) {
      lastSampleRef.current = profile;
      cb(profile);
    }
  };

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !mediaUrl) return;
    const syncPlay = () => {
      const hidden = typeof document !== "undefined" && document.hidden;
      if (playing && visible && !hidden) {
        el.play().catch(() => {});
      } else {
        try {
          el.pause();
        } catch {}
      }
    };
    syncPlay();
    document.addEventListener("visibilitychange", syncPlay);
    return () => document.removeEventListener("visibilitychange", syncPlay);
  }, [playing, visible, mediaUrl, loadedUrl]);

  useEffect(() => {
    if (!onSampleFrame || loadedUrl !== mediaUrl || !visible) return;
    const sampleVisible = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      emitFrameSample();
    };
    const warmId = window.setTimeout(sampleVisible, 350);
    if (!playing) {
      return () => window.clearTimeout(warmId);
    }
    const intervalId = window.setInterval(sampleVisible, 6000);
    return () => {
      window.clearTimeout(warmId);
      window.clearInterval(intervalId);
    };
  }, [Boolean(onSampleFrame), loadedUrl, mediaUrl, playing, visible]);

  useEffect(() => {
    return () => {
      const el = videoRef.current;
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute("src");
        el.load();
      } catch {}
    };
  }, [mediaUrl]);

  if (!mediaUrl || failedUrl === mediaUrl) return null;

  const isReady = loadedUrl === mediaUrl && visible;

  return (
    <video
      key={mediaUrl}
      ref={videoRef}
      src={mediaUrl}
      className={`pro-canvas-video${isReady ? " is-ready" : ""}${className ? ` ${className}` : ""}`}
      muted
      loop
      playsInline
      autoPlay
      preload="metadata"
      aria-hidden="true"
      onLoadedData={() => {
        setLoadedUrl(mediaUrl);
        onReady?.();
        emitFrameSample();
      }}
      onError={() => {
        setFailedUrl(mediaUrl);
        onError?.();
      }}
    />
  );
}

const ORDERED_QUALITIES = ["1080p", "720p", "480p", "360p", "240p", "144p"];

export const VIDEO_QUALITY_OPTIONS = [
  { id: "auto", label: "Auto" },
  { id: "1080p", label: "1080p" },
  { id: "720p", label: "720p" },
  { id: "480p", label: "480p" },
  { id: "360p", label: "360p" },
];

function resolveEffectiveVideoQuality(requested, availableList) {
  const list =
    Array.isArray(availableList) && availableList.length > 0
      ? availableList
      : ["1080p", "720p", "480p", "360p"];
  const req = String(requested || "auto").toLowerCase();
  if (req !== "auto" && list.includes(req)) return req;
  if (req !== "auto") {
    const reqIdx = ORDERED_QUALITIES.indexOf(req);
    if (reqIdx >= 0) {
      for (let i = reqIdx; i < ORDERED_QUALITIES.length; i += 1) {
        if (list.includes(ORDERED_QUALITIES[i])) return ORDERED_QUALITIES[i];
      }
    }
  }
  if (list.includes("1080p")) return "1080p";
  if (list.includes("720p")) return "720p";
  return list[0] || "720p";
}

export function MusicVideoStage({
  videoId,
  qualities = [],
  defaultQuality = "auto",
  playing = true,
  visible = true,
  track = null,
  currentTime = 0,
  duration = 0,
  onTogglePlay = null,
  onPrev = null,
  onNext = null,
  onSeek = null,
  onReady,
  onError,
  onSampleFrame,
}) {
  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const wrapRef = useRef(null);
  const sampleCbRef = useRef(onSampleFrame);
  sampleCbRef.current = onSampleFrame;
  const lastSampleRef = useRef(null);
  const hudTimerRef = useRef(0);

  const [selectedQuality, setSelectedQuality] = useState(defaultQuality || "auto");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState("");
  const [videoFs, setVideoFs] = useState(false);
  const [fsHudVisible, setFsHudVisible] = useState(false);

  const revealFsHud = (autoHide = true) => {
    setFsHudVisible(true);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    if (autoHide) {
      hudTimerRef.current = window.setTimeout(() => {
        setFsHudVisible(false);
      }, 4200);
    }
  };

  useEffect(() => {
    return () => {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("bfp-video-fs-active", Boolean(videoFs));
    if (!videoFs) {
      setFsHudVisible(false);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    }
    return () => {
      document.body.classList.remove("bfp-video-fs-active");
    };
  }, [videoFs]);

  const exitVideoFullscreen = async () => {
    setVideoFs(false);
    setFsHudVisible(false);
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch {}
    }
    try {
      window.chrome?.webview?.postMessage(JSON.stringify({ type: "window:fullscreen-exit" }));
    } catch {}
  };

  useEffect(() => {
    const onFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (stageRef.current && fsEl === stageRef.current) {
        setVideoFs(true);
      } else if (!fsEl) {
        setVideoFs(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape" && videoFs) {
        exitVideoFullscreen();
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [videoFs]);

  const toggleVideoFullscreen = async (e) => {
    if (e?.stopPropagation) e.stopPropagation();
    const el = stageRef.current;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (videoFs || (el && fsEl === el)) {
      await exitVideoFullscreen();
    } else {
      setVideoFs(true);
      revealFsHud(true);
      let entered = false;
      if (el) {
        try {
          if (el.requestFullscreen) {
            await el.requestFullscreen();
            entered = true;
          } else if (el.webkitRequestFullscreen) {
            el.webkitRequestFullscreen();
            entered = true;
          }
        } catch {}
      }
      if (!entered) {
        try {
          window.chrome?.webview?.postMessage(JSON.stringify({ type: "window:fullscreen-enter" }));
        } catch {}
      }
    }
  };

  useEffect(() => {
    setSelectedQuality(defaultQuality || "auto");
  }, [defaultQuality, videoId]);

  useEffect(() => {
    setMenuOpen(false);
    lastSampleRef.current = null;
  }, [videoId]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  const effectiveQuality = resolveEffectiveVideoQuality(selectedQuality, qualities);
  const autoPicked = resolveEffectiveVideoQuality("auto", qualities);
  const streamSrc = videoId
    ? `/api/video/stream/${encodeURIComponent(videoId)}?quality=${encodeURIComponent(effectiveQuality)}`
    : "";

  useEffect(() => {
    if (!visible || !streamSrc || loadedSrc === streamSrc) return undefined;
    const timer = window.setTimeout(() => {
      onError?.();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [visible, streamSrc, loadedSrc, onError]);

  const emitFrameSample = () => {
    const cb = sampleCbRef.current;
    const el = videoRef.current;
    if (!cb || !el || !el.videoWidth || !el.videoHeight) return;
    const profile = extractColorProfile(el, el.videoWidth, el.videoHeight, {
      includeDataUrl: true,
    });
    if (!profile) return;
    const prev = lastSampleRef.current;
    const accentShift = prev
      ? Math.hypot(profile.r - prev.r, profile.g - prev.g, profile.b - prev.b)
      : Infinity;
    const edgeShift = prev
      ? Math.hypot(profile.er - prev.er, profile.eg - prev.eg, profile.eb - prev.eb)
      : Infinity;
    if (!prev || accentShift > 22 || edgeShift > 24) {
      lastSampleRef.current = profile;
      cb(profile);
    }
  };

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !streamSrc) return;
    if (playing && visible) {
      el.play().catch(() => {});
    } else {
      try {
        el.pause();
      } catch {}
    }
  }, [playing, visible, streamSrc, loadedSrc]);

  useEffect(() => {
    if (!visible || !streamSrc) return;
    const syncOnce = () => {
      const el = videoRef.current;
      if (!el || el.readyState < 1) return;
      const shouldPlay = Boolean(playing && !audioEngine.buffering);
      if (!shouldPlay) {
        if (!el.paused) {
          try {
            el.pause();
          } catch {}
        }
        return;
      }

      const targetSec = audioEngine.getSmoothTimeSec();
      const baseRate = Number(audioEngine.getProSettings()?.playbackRate || 1);
      const drift = targetSec - (el.currentTime || 0);
      const absDrift = Math.abs(drift);

      if (absDrift > 0.22) {
        try {
          el.currentTime = targetSec;
          if (Math.abs((el.playbackRate || 1) - baseRate) > 0.01) {
            el.playbackRate = baseRate;
          }
        } catch {}
      } else if (absDrift > 0.045) {
        // Gentle playback-rate chase eliminates perceptible lip-sync drift without seek stutter.
        const adjRate = baseRate * (1 + Math.max(-0.08, Math.min(0.08, drift * 0.45)));
        if (Math.abs((el.playbackRate || 1) - adjRate) > 0.008) {
          try {
            el.playbackRate = adjRate;
          } catch {}
        }
      } else if (Math.abs((el.playbackRate || 1) - baseRate) > 0.008) {
        try {
          el.playbackRate = baseRate;
        } catch {}
      }

      if (el.paused) {
        el.play().catch(() => {});
      }
    };
    syncOnce();
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      syncOnce();
    }, 120);
    return () => window.clearInterval(id);
  }, [visible, streamSrc, playing, loadedSrc]);

  useEffect(() => {
    if (!onSampleFrame || loadedSrc !== streamSrc || !visible) return;
    const sampleVisible = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      emitFrameSample();
    };
    const warmId = window.setTimeout(sampleVisible, 350);
    if (!playing) {
      return () => window.clearTimeout(warmId);
    }
    const intervalId = window.setInterval(sampleVisible, 6000);
    return () => {
      window.clearTimeout(warmId);
      window.clearInterval(intervalId);
    };
  }, [Boolean(onSampleFrame), loadedSrc, streamSrc, playing, visible]);

  useEffect(() => {
    return () => {
      const el = videoRef.current;
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute("src");
        el.load();
      } catch {}
    };
  }, [streamSrc]);

  if (!videoId || !streamSrc) return null;

  const isReady = loadedSrc === streamSrc && visible;
  const shownQualities =
    Array.isArray(qualities) && qualities.length > 0
      ? qualities
      : ["1080p", "720p", "480p", "360p"];

  const safeDur = Math.max(1, Number(duration || track?.duration || 0));
  const safeCur = Math.max(0, Math.min(safeDur, Number(currentTime || 0)));

  return (
    <div
      ref={stageRef}
      className={`bfp-video-stage${videoFs ? " is-video-fullscreen" : ""}${fsHudVisible ? " is-hud-visible" : ""}`}
      onClick={(e) => {
        if (!videoFs) return;
        e.stopPropagation();
        if (fsHudVisible) {
          setFsHudVisible(false);
          if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
        } else {
          revealFsHud(true);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        toggleVideoFullscreen();
      }}
    >
      <video
        key={streamSrc}
        ref={videoRef}
        src={streamSrc}
        className={`pro-canvas-video bfp-music-video${isReady ? " is-ready" : ""}`}
        muted
        playsInline
        autoPlay
        preload="auto"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          try {
            el.currentTime = audioEngine.getSmoothTimeSec();
            el.playbackRate = Number(audioEngine.getProSettings()?.playbackRate || 1);
          } catch {}
        }}
        onLoadedData={(e) => {
          const el = e.currentTarget;
          try {
            const target = audioEngine.getSmoothTimeSec();
            if (Math.abs((el.currentTime || 0) - target) > 0.08) {
              el.currentTime = target;
            }
          } catch {}
          setLoadedSrc(streamSrc);
          onReady?.();
          emitFrameSample();
        }}
        onCanPlay={(e) => {
          const el = e.currentTarget;
          try {
            const target = audioEngine.getSmoothTimeSec();
            if (Math.abs((el.currentTime || 0) - target) > 0.08) {
              el.currentTime = target;
            }
          } catch {}
        }}
        onError={() => {
          onError?.();
        }}
      />

      <div
        ref={wrapRef}
        className="bfp-video-quality-wrap bfp-interactive"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="bfp-video-quality-btn"
          title="Qualité de la vidéo"
          aria-label="Qualité de la vidéo"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span className="bfp-vq-badge">HD</span>
          <span>
            {selectedQuality === "auto" ? `Auto (${effectiveQuality})` : effectiveQuality}
          </span>
          <span style={{ opacity: 0.7, fontSize: 10 }}>▾</span>
        </button>

        <button
          type="button"
          className="bfp-video-quality-btn bfp-video-fs-btn"
          title={videoFs ? "Quitter le plein écran vidéo" : "Plein écran vidéo"}
          aria-label={videoFs ? "Quitter le plein écran vidéo" : "Plein écran vidéo"}
          onClick={toggleVideoFullscreen}
        >
          {videoFs ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>

        {menuOpen && (
          <div className="ctx-menu bfp-video-quality-menu">
            <div className="pro-lyrics-menu-heading">Qualité vidéo</div>
            <button
              type="button"
              className="ctx-item"
              style={{
                justifyContent: "space-between",
                color: selectedQuality === "auto" ? "var(--accent)" : undefined,
                fontWeight: selectedQuality === "auto" ? 600 : 400,
              }}
              onClick={() => {
                setSelectedQuality("auto");
                setMenuOpen(false);
              }}
            >
              <span>Auto ({autoPicked})</span>
              {selectedQuality === "auto" && <span>✓</span>}
            </button>
            {shownQualities.map((q) => (
              <button
                key={q}
                type="button"
                className="ctx-item"
                style={{
                  justifyContent: "space-between",
                  color: selectedQuality === q ? "var(--accent)" : undefined,
                  fontWeight: selectedQuality === q ? 600 : 400,
                }}
                onClick={() => {
                  setSelectedQuality(q);
                  setMenuOpen(false);
                }}
              >
                <span>
                  {q}
                  {q === "1080p" || q === "720p" ? " HD" : ""}
                </span>
                {selectedQuality === q && <span>✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {videoFs && (
        <div
          className={`bfp-video-fs-hud${fsHudVisible ? " is-visible" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            revealFsHud(true);
          }}
        >
          <div className="bfp-video-fs-meta">
            <div className="bfp-video-fs-title">{track?.title || "Vidéo"}</div>
            <div className="bfp-video-fs-artist">{formatArtists(track?.artists)}</div>
          </div>

          <div className="bfp-video-fs-scrub">
            <span className="bfp-video-fs-time">{formatTime(safeCur)}</span>
            <input
              type="range"
              className="bfp-video-fs-range"
              min={0}
              max={safeDur}
              step={0.5}
              value={safeCur}
              onChange={(e) => {
                onSeek?.(Number(e.target.value));
                revealFsHud(true);
              }}
            />
            <span className="bfp-video-fs-time">{formatTime(safeDur)}</span>
          </div>

          <div className="bfp-video-fs-actions">
            <div className="bfp-video-fs-transport">
              <button
                type="button"
                className="bfp-video-fs-ctrl"
                title="Précédent"
                onClick={() => {
                  onPrev?.();
                  revealFsHud(true);
                }}
              >
                <SkipBack size={18} />
              </button>
              <button
                type="button"
                className="bfp-video-fs-ctrl is-primary"
                title={playing ? "Pause" : "Lecture"}
                onClick={() => {
                  onTogglePlay?.();
                  revealFsHud(true);
                }}
              >
                {playing ? <Pause size={20} /> : <Play size={20} />}
              </button>
              <button
                type="button"
                className="bfp-video-fs-ctrl"
                title="Suivant"
                onClick={() => {
                  onNext?.();
                  revealFsHud(true);
                }}
              >
                <SkipForward size={18} />
              </button>
            </div>
            <button
              type="button"
              className="bfp-video-fs-ctrl"
              title="Quitter le plein écran vidéo"
              onClick={toggleVideoFullscreen}
            >
              <Minimize2 size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
