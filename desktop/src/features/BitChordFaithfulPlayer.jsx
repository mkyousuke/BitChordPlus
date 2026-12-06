import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Ellipsis,
  LoaderCircle,
  Repeat,
  Repeat1,
  Shuffle,
  Star,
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
  resolveAndOpenAlbum,
  resolveAndOpenArtist,
  useApp,
} from "../core/app-context.js";
import { audioEngine } from "../core/audio-pro.js";
import {
  closePlayerTrackMenu,
  getCachedMotionArtwork,
  hasCachedMotionArtwork,
  openPlayerTrackMenu,
  setCachedMotionArtwork,
  usePlayerMediaStore,
} from "../core/player-media-store.js";
import { AppleMotionVideo } from "./AppleMotionVideo.jsx";
import {
  MusicVideoStage,
  sampleImageColors,
  SpotifyCanvasVideo,
  useSpotifyCanvas,
  useTrackVideo,
} from "./SpotifyCanvas.jsx";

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
    settings,
    openTarget,
    openLyricsView,
    getPlaybackTimeSec,
    seekPlayback,
    setPlaybackVolume,
    togglePlaybackMute,
    isRemoteMirror,
    showToast,
    apiFetch,
  } = useApp();

  const { coverMode, menu: playerMenu } = usePlayerMediaStore();

  const [posSec, setPosSec] = useState(() => (getPlaybackTimeSec ? getPlaybackTimeSec() : audioEngine.getSmoothTimeSec()));
  const [dragRatio, setDragRatio] = useState(null);
  const [seekHover, setSeekHover] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [canvasZen, setCanvasZen] = useState(false);
  const [canvasVisual, setCanvasVisual] = useState(null);
  const [videoVisual, setVideoVisual] = useState(null);
  const [coverVisual, setCoverVisual] = useState(null);

  const seekRef = useRef(null);
  const volRef = useRef(null);
  const moreBtnRef = useRef(null);

  const isDrawer = variant === "drawer";

  useEffect(() => {
    setCanvasReady(false);
    setMotionReady(false);
    setVideoReady(false);
    setCanvasZen(false);
    setCanvasVisual(null);
    setVideoVisual(null);
    setCoverVisual(null);
  }, [currentTrack?.id]);

  const [appleMotion, setAppleMotion] = useState(null);
  const [motionReady, setMotionReady] = useState(false);

  const videoState = useTrackVideo(currentTrack, {
    active: Boolean(active && currentTrack && !isRemoteMirror),
    autoPlayVideos: settings?.preferSongOverVideo === false && settings?.autoPlayVideos !== false,
  });

  const canvasState = useSpotifyCanvas(currentTrack, {
    surface: isDrawer ? "drawer" : "fullscreen",
    active: Boolean(active && currentTrack),
  });

  const wantVideo = Boolean(videoState.isVideoMode && videoState.hasVideo && videoState.videoId);
  const hasActiveVideo = Boolean(wantVideo && videoReady);

  const wantCanvas = Boolean(
    !wantVideo &&
      canvasState.hasCanvas &&
      canvasState.mediaUrl &&
      (coverMode === "auto" || coverMode === "canvas"),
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
    if (hasCachedMotionArtwork(key)) {
      setAppleMotion(getCachedMotionArtwork(key));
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
        setCachedMotionArtwork(key, val);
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
    !wantVideo &&
      !wantCanvas &&
      settings?.appleMotionArtwork !== false &&
      appleMotion?.url &&
      (coverMode === "auto" || coverMode === "motion"),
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
    if (!active) {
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
  }, [dragRatio]);

  const handleVolumeAt = (clientX) => {
    const el = volRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vol = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    if (setPlaybackVolume) setPlaybackVolume(vol);
    else audioEngine.setVolume(vol);
  };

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
    if (isDrawer) return;
    if (e.target.closest("button, a, [role='slider'], .inline-link, .bfp-interactive")) {
      return;
    }
    setCanvasZen((prev) => !prev);
  };

  useEffect(() => {
    if (isDrawer && canvasZen) setCanvasZen(false);
  }, [isDrawer, canvasZen]);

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

  const showFullscreenEdgeBlur = settings?.fullscreenCoverBlur !== false;

  return (
    <div
      className={`bfp-card bfp-card--${variant}${compactSide ? " bfp-card--compact-side" : ""}${!isDrawer && !showFullscreenEdgeBlur ? " bfp-card--no-edge-blur" : ""}${hasMovingMedia ? " has-canvas" : ""}${hasActiveMotionCover ? " has-motion-cover" : ""}${wantVideo ? " has-video" : ""}${canvasZen ? " is-zen" : ""}`}
      style={{
        "--bfp-accent": effectiveAccent,
        "--bfp-edge-color": effectiveEdgeColor,
        "--bfp-left-edge-color": effectiveLeftEdgeColor,
      }}
      onClick={handleCardCanvasClick}
      title={isDrawer ? undefined : canvasZen ? "Cliquer pour afficher les contrôles" : "Cliquer pour masquer les contrôles"}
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
        <div className={`bfp-cover-fade${hasActiveCanvas || hasActiveVideo ? " is-hidden" : ""}`}>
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
                videoState.exitVideoMode?.();
                showToast?.("Vidéo indisponible");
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
                    {artist.id || (artist.name && artist.name !== "YouTube Music") ? (
                      <span
                        className="inline-link"
                        role="link"
                        tabIndex={0}
                        onClick={() => resolveAndOpenArtist({ artist, openTarget, apiFetch, showToast })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            resolveAndOpenArtist({ artist, openTarget, apiFetch, showToast });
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
              {currentTrack.album?.name && (
                <>
                  <span> — </span>
                  <span
                    className="inline-link"
                    role="link"
                    tabIndex={0}
                    onClick={() => resolveAndOpenAlbum({ track: currentTrack, openTarget, apiFetch, showToast })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        resolveAndOpenAlbum({ track: currentTrack, openTarget, apiFetch, showToast });
                      }
                    }}
                  >
                    {currentTrack.album.name}
                  </span>
                </>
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
              aria-expanded={Boolean(playerMenu)}
              onClick={() => {
                if (playerMenu) {
                  closePlayerTrackMenu();
                  return;
                }
                const rect = moreBtnRef.current?.getBoundingClientRect();
                openPlayerTrackMenu({
                  x: rect?.left ?? 24,
                  y: rect?.top ?? 24,
                  anchorRect: rect || null,
                });
              }}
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
    </div>
  );
}
