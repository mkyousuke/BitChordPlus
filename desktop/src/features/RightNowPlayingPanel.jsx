import { useEffect, useState } from "react";
import { Disc3, Film, MicVocal, Star } from "lucide-react";
import {
  artProxy,
  filterValidArtists,
  formatArtists,
  pickThumb,
  useApp,
} from "../core/app-context.js";
import { AppleMotionVideo } from "./AppleMotionVideo.jsx";
import { SpotifyCanvasVideo, useSpotifyCanvas } from "./SpotifyCanvas.jsx";

const drawerMotionCache = new Map();

export function RightNowPlayingPanel() {
  const {
    currentTrack,
    playback,
    likedIds,
    toggleLike,
    openTarget,
    setNpOpen,
    openLyricsView,
    settings,
  } = useApp();

  const [preferStaticCover, setPreferStaticCover] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [appleMotion, setAppleMotion] = useState(null);
  const [motionReady, setMotionReady] = useState(false);

  useEffect(() => {
    setPreferStaticCover(false);
    setCanvasReady(false);
    setMotionReady(false);
  }, [currentTrack?.id]);

  const { hasCanvas, mediaUrl } = useSpotifyCanvas(currentTrack, {
    surface: "drawer",
    active: Boolean(currentTrack),
  });

  useEffect(() => {
    const enabled = settings?.appleMotionArtwork !== false;
    if (!enabled || !currentTrack?.title) {
      setAppleMotion(null);
      return;
    }
    const artist = formatArtists(currentTrack.artists);
    const album = currentTrack.album?.name || "";
    const key = `${currentTrack.id || ""}|${artist}|${album || currentTrack.title}`;
    if (drawerMotionCache.has(key)) {
      setAppleMotion(drawerMotionCache.get(key));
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
        drawerMotionCache.set(key, val);
        if (drawerMotionCache.size > 120) {
          const oldest = drawerMotionCache.keys().next().value;
          if (oldest) drawerMotionCache.delete(oldest);
        }
        setAppleMotion(val);
      })
      .catch(() => {
        if (!cancelled) setAppleMotion(null);
      });
    return () => {
      cancelled = true;
    };
  }, [settings?.appleMotionArtwork, currentTrack?.id, currentTrack?.title, currentTrack?.album?.name]);

  if (!currentTrack) return null;

  const coverUrl = artProxy(pickThumb(currentTrack.thumbs, 544));
  const liked = likedIds.has(currentTrack.id);
  const showCanvasVideo = Boolean(hasCanvas && mediaUrl && !preferStaticCover);
  const showMotionCover = Boolean(
    !showCanvasVideo && settings?.appleMotionArtwork !== false && appleMotion?.url,
  );
  const artists = filterValidArtists(currentTrack.artists);

  return (
    <div className="pro-drawer-hero">
      <div
        className={`pro-drawer-media${showCanvasVideo && canvasReady ? " has-canvas" : ""}${showMotionCover && motionReady ? " has-motion-cover" : ""}`}
        onClick={() => setNpOpen(true)}
        role="button"
        tabIndex={0}
        title="Ouvrir le lecteur plein écran"
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setNpOpen(true);
          }
        }}
      >
        {coverUrl ? (
          <img src={coverUrl} alt={currentTrack.title} draggable={false} />
        ) : (
          <div className="pro-drawer-media-fallback">
            <Disc3 size={42} />
          </div>
        )}

        {showMotionCover && (
          <AppleMotionVideo
            url={appleMotion.url}
            fallbackUrl={appleMotion.fallbackUrl}
            playing={playback?.playing !== false}
            className="pro-drawer-motion-cover"
            onReady={() => setMotionReady(true)}
          />
        )}

        {showCanvasVideo && (
          <SpotifyCanvasVideo
            mediaUrl={mediaUrl}
            playing={playback?.playing !== false}
            visible={showCanvasVideo}
            onReady={() => setCanvasReady(true)}
            onError={() => setCanvasReady(false)}
          />
        )}

        <div className="pro-drawer-media-scrim" />

        {hasCanvas && (
          <button
            type="button"
            className="pro-canvas-badge"
            title={
              preferStaticCover
                ? "Passer au Spotify Canvas"
                : appleMotion?.url && settings?.appleMotionArtwork !== false
                  ? "Passer à la pochette animée"
                  : "Passer à la pochette"
            }
            onClick={(e) => {
              e.stopPropagation();
              setPreferStaticCover((v) => !v);
            }}
          >
            <Film size={12} />
            <span>
              {preferStaticCover
                ? motionReady
                  ? "Pochette animée"
                  : "Pochette"
                : "Canvas"}
            </span>
          </button>
        )}
      </div>

      <div className="pro-drawer-meta">
        <div className="pro-drawer-title-row">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              className="pro-drawer-title"
              title={currentTrack.title}
              onClick={() => setNpOpen(true)}
            >
              {currentTrack.title}
            </div>
            <div className="pro-drawer-artists">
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

          <div className="pro-drawer-quick-actions">
            <button
              type="button"
              className="icon-circle-btn"
              title={liked ? "Retirer des Titres aimés" : "Ajouter aux Titres aimés"}
              aria-label={liked ? "Retirer des favoris" : "Aimer ce titre"}
              style={{ width: 30, height: 30, color: liked ? "var(--accent)" : undefined }}
              onClick={() => toggleLike(currentTrack)}
            >
              <Star size={15} fill={liked ? "var(--accent)" : "none"} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="icon-circle-btn"
              title="Paroles (L)"
              aria-label="Ouvrir les paroles"
              style={{ width: 30, height: 30 }}
              onClick={() => openLyricsView?.()}
            >
              <MicVocal size={14} />
            </button>
          </div>
        </div>

        {currentTrack.album?.name && (
          <div className="pro-drawer-album">
            <Disc3 size={13} style={{ flexShrink: 0, opacity: 0.72 }} />
            {currentTrack.album.id ? (
              <span
                className="inline-link"
                role="link"
                tabIndex={0}
                title={currentTrack.album.name}
                onClick={() => openTarget({ kind: "album", id: currentTrack.album.id })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openTarget({ kind: "album", id: currentTrack.album.id });
                  }
                }}
              >
                {currentTrack.album.name}
              </span>
            ) : (
              <span title={currentTrack.album.name}>{currentTrack.album.name}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
