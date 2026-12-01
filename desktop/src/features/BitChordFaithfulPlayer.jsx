import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronRight,
  Disc3,
  Ellipsis,
  ExternalLink,
  Film,
  Info,
  ListPlus,
  LoaderCircle,
  Minus,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  Star,
  UserRound,
  Video,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  artProxy,
  filterValidArtists,
  formatArtists,
  formatTime,
  pickThumb,
  useApp,
} from "../core/app-context.js";
import { audioEngine } from "../core/audio-pro.js";
import { AppleMotionVideo } from "./AppleMotionVideo.jsx";
const TrackCreditsModal = lazy(() =>
  import("./TrackCreditsModal.jsx").then((m) => ({ default: m.TrackCreditsModal })),
);
import {
  MusicVideoStage,
  sampleImageColors,
  SpotifyCanvasVideo,
  useSpotifyCanvas,
  useTrackVideo,
} from "./SpotifyCanvas.jsx";

const bfpMotionCache = new Map();

function SkipBackGlyph({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 6.4c0-.9-.98-1.45-1.74-.96L2.8 11.04a1.14 1.14 0 0 0 0 1.92l8.96 5.6c.76.48 1.74-.07 1.74-.96V6.4Zm11.5 0c0-.9-.98-1.45-1.74-.96l-8.96 5.6a1.14 1.14 0 0 0 0 1.92l8.96 5.6c.76.48 1.74-.07 1.74-.96V6.4Z" />
    </svg>
  );
}

function SkipForwardGlyph({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 24" fill="currentColor" aria-hidden="true">
      <path d="M3 6.4c0-.9.98-1.45 1.74-.96l8.96 5.6a1.14 1.14 0 0 1 0 1.92l-8.96 5.6C3.98 19.04 3 18.5 3 17.6V6.4Zm11.5 0c0-.9.98-1.45 1.74-.96l8.96 5.6a1.14 1.14 0 0 1 0 1.92l-8.96 5.6c-.76.48-1.74-.07-1.74-.96V6.4Z" />
    </svg>
  );
}

function PlayGlyph({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7.2 4.65c0-1.08 1.18-1.74 2.1-1.18l11.2 6.85a1.38 1.38 0 0 1 0 2.36l-11.2 6.85c-.92.56-2.1-.1-2.1-1.18V4.65Z" />
    </svg>
  );
}

function PauseGlyph({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4.2" width="4.4" height="15.6" rx="1.6" />
      <rect x="13.6" y="4.2" width="4.4" height="15.6" rx="1.6" />
    </svg>
  );
}

function getSyncedLyricPreview(sources, selectedIdx, timeMs, offsetMs) {
  const src = sources?.[selectedIdx];
  if (!src || src.sync === "unsynced" || !Array.isArray(src.lines) || src.lines.length === 0) {
    return "";
  }
  const adjustedMs = timeMs + (Number(offsetMs) || 0) + 120;
  let current = null;
  for (let idx = 0; idx < src.lines.length; idx += 1) {
    const line = src.lines[idx];
    if (!line || typeof line.start !== "number") continue;
    if (line.start <= adjustedMs) {
      current = line;
    } else {
      break;
    }
  }
  if (!current) return "";
  const endMs =
    typeof current.dur === "number" && current.dur > 0 ? current.start + current.dur : Infinity;
  if (adjustedMs > endMs + 2800) {
    return "";
  }
  return String(current.text || "").trim();
}

export function BitChordFaithfulPlayer({
  variant = "fullscreen",
  compactSide = false,
  active = true,
  npTab = "lyrics",
  setNpTab,
  onHasCanvasChange,
  onCanvasVisualChange,
}) {
  const {
    currentTrack,
    playback,
    repeat,
    setRepeat,
    togglePlay,
    nextTrack,
    prevTrack,
    shuffleUpcoming,
    shuffleOn,
    likedIds,
    toggleLike,
    accentColor,
    lyricsSources,
    selectedLyricsIdx,
    setSelectedLyricsIdx,
    settings,
    updateSettings,
    openTarget,
    startRadio,
    setPlaylistModalTracks,
    openLyricsView,
    getPlaybackTimeSec,
    seekPlayback,
    setPlaybackVolume,
    togglePlaybackMute,
  } = useApp();

  const [posSec, setPosSec] = useState(() => (getPlaybackTimeSec ? getPlaybackTimeSec() : audioEngine.getSmoothTimeSec()));
  const [dragRatio, setDragRatio] = useState(null);
  const [seekHover, setSeekHover] = useState(false);
  const [preferStaticCover, setPreferStaticCover] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [canvasZen, setCanvasZen] = useState(false);
  const [canvasVisual, setCanvasVisual] = useState(null);
  const [videoVisual, setVideoVisual] = useState(null);
  const [coverVisual, setCoverVisual] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({
    bottom: 24,
    top: undefined,
    right: 24,
    maxHeight: 340,
  });

  const seekRef = useRef(null);
  const volRef = useRef(null);
  const moreBtnRef = useRef(null);
  const menuPortalRef = useRef(null);

  const isDrawer = variant === "drawer";

  useEffect(() => {
    setPreferStaticCover(false);
    setCanvasReady(false);
    setMotionReady(false);
    setVideoReady(false);
    setCanvasZen(false);
    setCanvasVisual(null);
    setVideoVisual(null);
    setCoverVisual(null);
    setMenuOpen(false);
  }, [currentTrack?.id]);

  const [creditsOpen, setCreditsOpen] = useState(false);
  const [appleMotion, setAppleMotion] = useState(null);
  const [motionReady, setMotionReady] = useState(false);

  const videoState = useTrackVideo(currentTrack, {
    active: Boolean(active && currentTrack),
    autoPlayVideos: settings?.preferSongOverVideo === false && settings?.autoPlayVideos !== false,
  });

  const canvasState = useSpotifyCanvas(currentTrack, {
    surface: isDrawer ? "drawer" : "fullscreen",
    active: Boolean(active && currentTrack),
  });

  const wantVideo = Boolean(videoState.isVideoMode && videoState.hasVideo && videoState.videoId);
  const hasActiveVideo = Boolean(wantVideo && videoReady);

  const wantCanvas = Boolean(
    !wantVideo && canvasState.hasCanvas && canvasState.mediaUrl && !preferStaticCover,
  );

  useEffect(() => {
    const enabled = settings?.appleMotionArtwork !== false;
    if (!active || !enabled || wantVideo || !currentTrack?.title) {
      setAppleMotion(null);
      return;
    }
    const artist = formatArtists(currentTrack.artists);
    const album = currentTrack.album?.name || "";
    const key = `${currentTrack.id || ""}|${artist}|${album || currentTrack.title}`;
    if (bfpMotionCache.has(key)) {
      setAppleMotion(bfpMotionCache.get(key));
      return;
    }
    let cancelled = false;
    const qs = new URLSearchParams({
      title: currentTrack.title || "",
      artist,
      album,
    });
    fetch(`/api/apple-motion?${qs.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const val = data?.found && data?.url ? data : null;
        bfpMotionCache.set(key, val);
        if (bfpMotionCache.size > 120) {
          const oldest = bfpMotionCache.keys().next().value;
          if (oldest) bfpMotionCache.delete(oldest);
        }
        setAppleMotion(val);
      })
      .catch(() => {
        if (!cancelled) setAppleMotion(null);
      });
    return () => {
      cancelled = true;
    };
  }, [active, settings?.appleMotionArtwork, wantVideo, currentTrack?.id, currentTrack?.title, currentTrack?.album?.name]);
  const hasActiveCanvas = Boolean(wantCanvas && canvasReady);
  const wantMotionCover = Boolean(
    !wantVideo && !wantCanvas && settings?.appleMotionArtwork !== false && appleMotion?.url,
  );
  const hasActiveMotionCover = Boolean(wantMotionCover && motionReady);
  const hasMovingMedia = Boolean(hasActiveVideo || hasActiveCanvas || hasActiveMotionCover);
  const activeMediaVisual = hasActiveVideo
    ? videoVisual
    : hasActiveCanvas
      ? canvasVisual
      : null;

  useEffect(() => {
    if (!wantVideo) {
      setVideoReady(false);
      setVideoVisual(null);
    }
  }, [wantVideo]);

  useEffect(() => {
    if (!wantCanvas) {
      setCanvasReady(false);
      setCanvasVisual(null);
    }
  }, [wantCanvas]);

  useEffect(() => {
    if (!wantMotionCover) {
      setMotionReady(false);
    }
  }, [wantMotionCover]);

  useEffect(() => {
    onHasCanvasChange?.(Boolean((hasActiveCanvas || hasActiveMotionCover) && !wantVideo));
  }, [hasActiveCanvas, hasActiveMotionCover, wantVideo, onHasCanvasChange]);

  useEffect(() => {
    onCanvasVisualChange?.(hasMovingMedia ? activeMediaVisual : null);
  }, [hasMovingMedia, activeMediaVisual, onCanvasVisualChange]);

  useEffect(() => {
    if (!hasMovingMedia && canvasZen) {
      setCanvasZen(false);
    }
  }, [hasMovingMedia, canvasZen]);

  useEffect(() => {
    if (!active) {
      setMenuOpen(false);
      return;
    }
    const readTime = () => (getPlaybackTimeSec ? getPlaybackTimeSec() : audioEngine.getSmoothTimeSec());
    const syncTime = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      setPosSec(readTime());
    };
    syncTime();
    if (!playback?.playing) return;
    const id = window.setInterval(syncTime, 250);
    document.addEventListener("visibilitychange", syncTime);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", syncTime);
    };
  }, [active, playback?.playing, playback?.position, currentTrack?.id, getPlaybackTimeSec]);

  const duration = Number(playback?.duration || currentTrack?.duration || 0);
  const ratio =
    dragRatio !== null
      ? dragRatio
      : duration > 0
        ? Math.max(0, Math.min(1, posSec / duration))
        : 0;
  const shownSec = duration > 0 ? ratio * duration : posSec;
  const remainingSec = Math.max(0, duration - shownSec);

  const handleSeekAt = (clientX, commit) => {
    const el = seekRef.current;
    if (!el || duration <= 0) return;
    const rect = el.getBoundingClientRect();
    const nextRatio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    if (commit) {
      setDragRatio(null);
      if (seekPlayback) seekPlayback(nextRatio * duration);
      else audioEngine.seekTo(nextRatio * duration);
      setPosSec(nextRatio * duration);
    } else {
      setDragRatio(nextRatio);
    }
  };

  useEffect(() => {
    if (dragRatio === null) return;
    const onMove = (e) => handleSeekAt(e.clientX, false);
    const onUp = (e) => handleSeekAt(e.clientX, true);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  });

  const handleVolumeAt = (clientX) => {
    const el = volRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vol = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    if (setPlaybackVolume) setPlaybackVolume(vol);
    else audioEngine.setVolume(vol);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const updateAnchor = () => {
      const btn = moreBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const openUp = rect.top >= 310 || rect.top > window.innerHeight - rect.bottom;
      setMenuPos({
        bottom: openUp ? Math.max(12, window.innerHeight - rect.top + 8) : undefined,
        top: openUp ? undefined : Math.max(12, rect.bottom + 8),
        right: Math.max(12, Math.min(window.innerWidth - 276, window.innerWidth - rect.right)),
        maxHeight: Math.max(
          180,
          openUp ? rect.top - 16 : window.innerHeight - rect.bottom - 16,
        ),
      });
    };
    updateAnchor();
    const onDown = (e) => {
      if (
        menuPortalRef.current &&
        !menuPortalRef.current.contains(e.target) &&
        moreBtnRef.current &&
        !moreBtnRef.current.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("resize", updateAnchor);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", updateAnchor);
    };
  }, [menuOpen]);

  const liveLyricLine = useMemo(
    () =>
      getSyncedLyricPreview(
        lyricsSources,
        selectedLyricsIdx,
        shownSec * 1000,
        settings?.lyricsOffsetMs,
      ),
    [lyricsSources, selectedLyricsIdx, shownSec, settings?.lyricsOffsetMs],
  );

  if (!currentTrack) return null;

  const coverRaw = pickThumb(currentTrack.thumbs, isDrawer ? 544 : 800);
  const coverUrl = artProxy(coverRaw);
  const blurCoverUrl = artProxy(pickThumb(currentTrack.thumbs, 128));
  const effectiveAccent =
    (hasMovingMedia && activeMediaVisual?.accentColor) ||
    coverVisual?.accentColor ||
    accentColor ||
    "#ff0033";
  const effectiveEdgeColor =
    (hasMovingMedia && activeMediaVisual?.edgeColor) ||
    coverVisual?.edgeColor ||
    effectiveAccent;
  const effectiveLeftEdgeColor =
    (hasMovingMedia && activeMediaVisual?.leftEdgeColor) ||
    coverVisual?.leftEdgeColor ||
    effectiveEdgeColor;
  const bridgeImageUrl =
    hasMovingMedia && activeMediaVisual?.dataUrl ? activeMediaVisual.dataUrl : blurCoverUrl;
  const liked = likedIds.has(currentTrack.id);
  const artists = filterValidArtists(currentTrack.artists);
  const volValue = playback?.muted ? 0 : Math.max(0, Math.min(1, Number(playback?.volume ?? 0.72)));
  const VolLeftIcon = playback?.muted || volValue <= 0.01 ? VolumeX : Volume1;
  const showInlineLyric = isDrawer || npTab !== "lyrics";

  const handleCardCanvasClick = (e) => {
    if (!hasMovingMedia) return;
    if (e.target.closest("button, a, [role='slider'], .inline-link, .bfp-interactive")) {
      return;
    }
    setCanvasZen((prev) => !prev);
  };

  const handleOpenLyrics = () => {
    if (isDrawer) {
      openLyricsView?.();
    } else {
      setNpTab?.(npTab === "lyrics" ? "art" : "lyrics");
    }
  };

  const cycleRepeat = () => {
    setRepeat((prev) => (prev === "off" ? "all" : prev === "all" ? "one" : "off"));
  };

  const renderContextMenu = () => {
    if (!menuOpen || typeof document === "undefined") return null;
    const firstArtist = artists.find((a) => a.id);
    return createPortal(
      <div
        ref={menuPortalRef}
        className="ctx-menu bfp-ctx-portal"
        style={{
          position: "fixed",
          bottom: menuPos.bottom !== undefined ? `${menuPos.bottom}px` : undefined,
          top: menuPos.top !== undefined ? `${menuPos.top}px` : undefined,
          right: `${menuPos.right}px`,
          maxHeight: `${menuPos.maxHeight}px`,
          overflowY: "auto",
          width: 264,
          zIndex: 280,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="ctx-item"
          disabled={!videoState.hasVideo}
          style={{
            justifyContent: "space-between",
            opacity: videoState.hasVideo ? 1 : 0.38,
            cursor: videoState.hasVideo ? "pointer" : "not-allowed",
            color: videoState.isVideoMode ? "var(--accent)" : undefined,
            fontWeight: videoState.isVideoMode ? 600 : 400,
          }}
          onClick={() => {
            if (!videoState.hasVideo) return;
            videoState.toggleVideoMode();
            setCanvasZen(false);
            setMenuOpen(false);
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <Video size={15} />
            {videoState.isVideoMode ? "Passer à l’audio" : "Passer à la vidéo"}
          </span>
          {!videoState.hasVideo && (
            <span style={{ fontSize: 11, opacity: 0.72 }}>
              {videoState.loading ? "…" : "Indisponible"}
            </span>
          )}
        </button>
        <div className="ctx-sep" />

        {canvasState.hasCanvas && !videoState.isVideoMode && (
          <>
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setPreferStaticCover((v) => !v);
                setCanvasZen(false);
                setMenuOpen(false);
              }}
            >
              <Film size={15} />
              {preferStaticCover
                ? "Passer au Spotify Canvas"
                : appleMotion?.url && settings?.appleMotionArtwork !== false
                  ? "Passer à la pochette animée"
                  : "Passer à la pochette"}
            </button>
            <div className="ctx-sep" />
          </>
        )}

        {lyricsSources.length > 0 && (
          <>
            <div
              style={{
                padding: "6px 10px 4px",
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.07em",
                color: "var(--text-faint)",
              }}
            >
              Source des paroles
            </div>
            {lyricsSources.map((src, idx) => (
              <button
                key={`${src.providerKey || src.provider}-${idx}`}
                type="button"
                className="ctx-item"
                style={{
                  justifyContent: "space-between",
                  color: idx === selectedLyricsIdx ? "var(--accent)" : undefined,
                  fontWeight: idx === selectedLyricsIdx ? 600 : 400,
                }}
                onClick={() => {
                  setSelectedLyricsIdx(idx);
                  handleOpenLyrics();
                  setMenuOpen(false);
                }}
              >
                <span>{src.provider}</span>
                <span style={{ fontSize: 11, opacity: 0.72 }}>
                  {src.sync === "word" || src.sync === "syllable"
                    ? "Mot à mot"
                    : src.sync === "line"
                      ? "Ligne"
                      : "Texte"}
                </span>
              </button>
            ))}
            <div className="ctx-sep" />
          </>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "4px 10px",
            fontSize: 12.5,
            color: "var(--text-dim)",
          }}
        >
          <span>Décalage</span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              className="icon-circle-btn"
              title="-100 ms"
              onClick={() =>
                updateSettings({
                  lyricsOffsetMs: Math.max(-2000, (settings?.lyricsOffsetMs || 0) - 100),
                })
              }
            >
              <Minus size={13} />
            </button>
            <span style={{ minWidth: 46, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
              {(settings?.lyricsOffsetMs || 0) > 0 ? "+" : ""}
              {settings?.lyricsOffsetMs || 0}ms
            </span>
            <button
              type="button"
              className="icon-circle-btn"
              title="+100 ms"
              onClick={() =>
                updateSettings({
                  lyricsOffsetMs: Math.min(2000, (settings?.lyricsOffsetMs || 0) + 100),
                })
              }
            >
              <Plus size={13} />
            </button>
            {(settings?.lyricsOffsetMs || 0) !== 0 && (
              <button
                type="button"
                className="icon-circle-btn"
                title="Réinitialiser"
                onClick={() => updateSettings({ lyricsOffsetMs: 0 })}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="ctx-sep" />

        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            startRadio(currentTrack);
            setMenuOpen(false);
          }}
        >
          <Radio size={15} />
          Démarrer la radio
        </button>

        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            setPlaylistModalTracks([currentTrack]);
            setMenuOpen(false);
          }}
        >
          <ListPlus size={15} />
          Ajouter à une playlist
        </button>

        {firstArtist?.id && (
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              openTarget({ kind: "artist", id: firstArtist.id });
              setMenuOpen(false);
            }}
          >
            <UserRound size={15} />
            Voir l’artiste
          </button>
        )}

        {currentTrack.album?.id && (
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              openTarget({ kind: "album", id: currentTrack.album.id });
              setMenuOpen(false);
            }}
          >
            <Disc3 size={15} />
            Voir l’album
          </button>
        )}

        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            setCreditsOpen(true);
            setMenuOpen(false);
          }}
        >
          <Info size={15} />
          Crédits du titre
        </button>

        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            window.open(
              `https://music.youtube.com/watch?v=${encodeURIComponent(currentTrack.id)}`,
              "_blank",
              "noopener",
            );
            setMenuOpen(false);
          }}
        >
          <ExternalLink size={15} />
          Ouvrir sur YouTube Music
        </button>
      </div>,
      document.body,
    );
  };

  const showFullscreenEdgeBlur = settings?.fullscreenCoverBlur !== false;

  return (
    <div
      className={`bfp-card bfp-card--${variant}${compactSide ? " bfp-card--compact-side" : ""}${!isDrawer && !showFullscreenEdgeBlur ? " bfp-card--no-edge-blur" : ""}${hasMovingMedia ? " has-canvas" : ""}${hasActiveMotionCover ? " has-motion-cover" : ""}${wantVideo ? " has-video" : ""}${hasMovingMedia && canvasZen ? " is-zen" : ""}`}
      style={{
        "--bfp-accent": effectiveAccent,
        "--bfp-edge-color": effectiveEdgeColor,
        "--bfp-left-edge-color": effectiveLeftEdgeColor,
      }}
      onClick={handleCardCanvasClick}
      title={
        hasMovingMedia
          ? canvasZen
            ? "Cliquer pour afficher les contrôles"
            : "Cliquer pour masquer les contrôles"
          : undefined
      }
    >
      <div className="bfp-media-stage">
        {isDrawer && (
          <>
            <div
              className="bfp-blur-bg"
              style={bridgeImageUrl ? { backgroundImage: `url("${bridgeImageUrl}")` } : undefined}
            />
            <div className="bfp-color-tint" />
          </>
        )}

        {/* Cas 1 : Pochette HD pleine hauteur (plein écran) ou fondue verticalement (tiroir) */}
        <div className={`bfp-cover-fade${hasActiveCanvas || hasActiveVideo || wantVideo ? " is-hidden" : ""}`}>
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={currentTrack.title}
              draggable={false}
              crossOrigin="anonymous"
              onLoad={(e) => {
                const sampled = sampleImageColors(e.currentTarget);
                if (sampled) setCoverVisual(sampled);
              }}
            />
          ) : (
            <div className="bfp-cover-fallback">
              <Disc3 size={56} />
            </div>
          )}
          {wantMotionCover && (
            <AppleMotionVideo
              url={appleMotion.url}
              fallbackUrl={appleMotion.fallbackUrl}
              playing={Boolean(active && playback?.playing !== false)}
              className="bfp-apple-motion-cover"
              onReady={() => setMotionReady(true)}
            />
          )}
        </div>

        {/* Cas 2 & 3 : Vidéo Spotify Canvas */}
        {wantCanvas && (
          <div className={`bfp-canvas-layer${canvasReady ? " is-ready" : ""}`}>
            <SpotifyCanvasVideo
              mediaUrl={canvasState.mediaUrl}
              playing={playback?.playing !== false}
              visible={Boolean(active && wantCanvas)}
              onReady={() => setCanvasReady(true)}
              onError={() => {
                setCanvasReady(false);
                setCanvasVisual(null);
              }}
              onSampleFrame={setCanvasVisual}
            />
          </div>
        )}

        {/* Mode « Passer à la vidéo » (Clip officiel YouTube Music avec sélecteur de qualité) */}
        {wantVideo && (
          <div className={`bfp-video-layer${videoReady ? " is-ready" : ""}`}>
            <MusicVideoStage
              videoId={videoState.videoId}
              qualities={videoState.qualities}
              defaultQuality={settings?.defaultVideoQuality || "auto"}
              playing={playback?.playing !== false}
              visible={Boolean(active && wantVideo)}
              track={currentTrack}
              currentTime={posSec}
              duration={duration}
              onTogglePlay={togglePlay}
              onPrev={prevTrack}
              onNext={nextTrack}
              onSeek={(sec) => (seekPlayback ? seekPlayback(sec) : audioEngine.seekTo(sec))}
              onReady={() => setVideoReady(true)}
              onError={() => {
                setVideoReady(false);
                setVideoVisual(null);
              }}
              onSampleFrame={setVideoVisual}
            />
          </div>
        )}

        {/* Transitions douces par dégradé coloré (droite toujours, gauche en mode centré) */}
        {!isDrawer && showFullscreenEdgeBlur && (
          <>
            {npTab === "art" && (
              <div className="bfp-edge-blur-bridge bfp-edge-blur-bridge--left" />
            )}
            <div className="bfp-edge-blur-bridge" />
          </>
        )}

        <div className="bfp-scrim" />
      </div>

      {/* Contrôles BitChord occupant toute la largeur de la pochette / du Canvas */}
      <div className="bfp-content">
        <div className="bfp-head-row bfp-interactive">
          <div className="bfp-meta-col">
            <div
              className="bfp-title"
              title={
                currentTrack.album?.name
                  ? `${currentTrack.title} — ${currentTrack.album.name}`
                  : currentTrack.title
              }
            >
              {currentTrack.title}
            </div>
            <div className="bfp-artists">
              {artists.length > 0 ? (
                artists.map((artist, idx) => (
                  <span key={`${artist.id || artist.name}-${idx}`}>
                    {idx > 0 && " & "}
                    {artist.id ? (
                      <span
                        className="inline-link"
                        role="link"
                        tabIndex={0}
                        onClick={() => openTarget({ kind: "artist", id: artist.id })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openTarget({ kind: "artist", id: artist.id });
                          }
                        }}
                      >
                        {artist.name}
                      </span>
                    ) : (
                      <span>{artist.name}</span>
                    )}
                  </span>
                ))
              ) : (
                <span>YouTube Music</span>
              )}
            </div>
          </div>

          <div className="bfp-head-actions">
            <button
              type="button"
              className={`bfp-circle-btn${liked ? " is-liked" : ""}`}
              title={liked ? "Retirer des Titres aimés" : "Ajouter aux Titres aimés"}
              aria-label={liked ? "Retirer des favoris" : "Aimer ce titre"}
              onClick={() => toggleLike(currentTrack)}
            >
              <Star
                size={isDrawer ? 14 : 16}
                fill={liked ? "#ffffff" : "none"}
                strokeWidth={2}
              />
            </button>
            <button
              ref={moreBtnRef}
              type="button"
              className="bfp-circle-btn"
              title="Options et paroles"
              aria-label="Options du titre"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <Ellipsis size={isDrawer ? 15 : 17} />
            </button>
          </div>
        </div>

        <div className="bfp-collapsible">
          {showInlineLyric && (
            <button
              type="button"
              className="bfp-lyric-line"
              title="Ouvrir les paroles en direct"
              onClick={handleOpenLyrics}
            >
              <span className="bfp-lyric-text">{liveLyricLine || "♪"}</span>
              <ChevronRight size={14} className="bfp-lyric-chevron" />
            </button>
          )}

          <div className="bfp-seek-wrap bfp-interactive">
            <div
              ref={seekRef}
              className="bfp-seek-hit"
              role="slider"
              aria-label="Progression"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(shownSec)}
              onPointerEnter={() => setSeekHover(true)}
              onPointerLeave={() => setSeekHover(false)}
              onPointerDown={(e) => handleSeekAt(e.clientX, false)}
            >
              <div className={`bfp-seek-track${seekHover || dragRatio !== null ? " is-active" : ""}`}>
                <div className="bfp-seek-fill" style={{ width: `${(ratio * 100).toFixed(2)}%` }} />
                <div
                  className="bfp-seek-knob"
                  style={{ left: `${(ratio * 100).toFixed(2)}%` }}
                />
              </div>
            </div>
            <div className="bfp-times">
              <span>{formatTime(shownSec)}</span>
              <span>-{formatTime(remainingSec)}</span>
            </div>
          </div>

          <div className="bfp-transport bfp-interactive">
            <button
              type="button"
              className={`bfp-aux-btn shuffle-toggle${shuffleOn ? " is-on" : ""}`}
              title="Lecture aléatoire"
              aria-pressed={shuffleOn}
              onClick={shuffleUpcoming}
            >
              <Shuffle size={isDrawer ? 14 : 16} />
            </button>

            <button
              type="button"
              className="bfp-skip-btn"
              title="Précédent"
              aria-label="Précédent"
              onClick={prevTrack}
            >
              <SkipBackGlyph size={isDrawer ? 22 : 25} />
            </button>

            <button
              type="button"
              className="bfp-play-btn"
              title={playback?.playing ? "Pause" : "Lecture"}
              aria-label={playback?.playing ? "Pause" : "Lecture"}
              onClick={togglePlay}
            >
              {playback?.buffering ? (
                <LoaderCircle
                  size={isDrawer ? 25 : 28}
                  style={{ animation: "bcSpin 0.9s linear infinite" }}
                />
              ) : playback?.playing ? (
                <PauseGlyph size={isDrawer ? 25 : 28} />
              ) : (
                <PlayGlyph size={isDrawer ? 25 : 28} />
              )}
            </button>

            <button
              type="button"
              className="bfp-skip-btn"
              title="Suivant"
              aria-label="Suivant"
              onClick={() => nextTrack()}
            >
              <SkipForwardGlyph size={isDrawer ? 22 : 25} />
            </button>

            <button
              type="button"
              className={`bfp-aux-btn${repeat !== "off" ? " is-on" : ""}`}
              title="Répéter"
              onClick={cycleRepeat}
            >
              {repeat === "one" ? (
                <Repeat1 size={isDrawer ? 14 : 16} />
              ) : (
                <Repeat size={isDrawer ? 14 : 16} />
              )}
            </button>
          </div>

          <div
            className="bfp-vol-row bfp-interactive"
            onWheel={(e) => {
              e.preventDefault();
              const nextVol = (playback?.volume ?? 0.72) + (e.deltaY < 0 ? 0.05 : -0.05);
              if (setPlaybackVolume) setPlaybackVolume(nextVol);
              else audioEngine.setVolume(nextVol);
            }}
          >
            <button
              type="button"
              className="bfp-vol-btn"
              title={playback?.muted ? "Réactiver le son (M)" : "Couper le son (M)"}
              aria-label={playback?.muted ? "Réactiver le son" : "Couper le son"}
              onClick={() => (togglePlaybackMute ? togglePlaybackMute() : audioEngine.toggleMute())}
            >
              <VolLeftIcon size={14} />
            </button>

            <div
              ref={volRef}
              className="bfp-vol-hit"
              role="slider"
              aria-label="Volume"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(volValue * 100)}
              onPointerDown={(e) => {
                handleVolumeAt(e.clientX);
                const onMove = (ev) => handleVolumeAt(ev.clientX);
                const onUp = () => {
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                };
                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
              }}
            >
              <div className="bfp-vol-track">
                <div className="bfp-vol-fill" style={{ width: `${(volValue * 100).toFixed(2)}%` }} />
                <div className="bfp-vol-thumb" style={{ left: `${(volValue * 100).toFixed(2)}%` }} />
              </div>
            </div>

            <button
              type="button"
              className="bfp-vol-btn"
              title="Augmenter le volume"
              aria-label="Augmenter le volume"
              onClick={() => {
                const nextVol = (playback?.volume ?? 0.72) + 0.08;
                if (setPlaybackVolume) setPlaybackVolume(nextVol);
                else audioEngine.setVolume(nextVol);
              }}
            >
              <Volume2 size={14} />
            </button>
          </div>
        </div>
      </div>

      {renderContextMenu()}
      {creditsOpen && (
        <Suspense fallback={null}>
          <TrackCreditsModal track={currentTrack} onClose={() => setCreditsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
