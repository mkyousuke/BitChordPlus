import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pause, Play, SkipBack, SkipForward, Star, X } from "lucide-react";
import { artProxy, formatArtists, formatTime, pickThumb, useApp } from "../core/app-context.js";
import { audioEngine } from "../core/audio-pro.js";

function PipContent({
  currentTrack,
  playback,
  liked,
  activeLyricText,
  getPlaybackTimeSec,
  onSeek,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleLike,
  onClose,
}) {
  const [pos, setPos] = useState(() => (getPlaybackTimeSec ? getPlaybackTimeSec() : playback.position || 0));
  useEffect(() => {
    const syncPos = () => setPos(getPlaybackTimeSec ? getPlaybackTimeSec() : playback.position || 0);
    syncPos();
    if (!playback.playing) return;
    const id = setInterval(syncPos, 250);
    return () => clearInterval(id);
  }, [playback.playing, playback.position, getPlaybackTimeSec]);

  const dur = playback.duration || currentTrack?.duration || 0;
  const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
  const cover = currentTrack ? artProxy(pickThumb(currentTrack.thumbs, 240)) : "";
  const artistStr = formatArtists(currentTrack?.artists);

  return (
    <div
      style={{
        height: "100vh",
        width: "100vw",
        margin: 0,
        padding: 14,
        boxSizing: "border-box",
        background: "linear-gradient(145deg, #16131c 0%, #0b0a0e 100%)",
        color: "#f2f0f5",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Inter', sans-serif",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        userSelect: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 10,
            overflow: "hidden",
            flexShrink: 0,
            background: "rgba(255,255,255,0.08)",
            boxShadow: "0 8px 22px rgba(0,0,0,0.45)",
          }}
        >
          {cover && (
            <img
              src={cover}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 15,
              fontWeight: 700,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {currentTrack?.title || "Aucune lecture"}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "rgba(255,255,255,0.68)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              marginTop: 2,
            }}
          >
            {artistStr || "YouTube Music — BitChord"}
          </div>
          {activeLyricText && (
            <div
              style={{
                fontSize: 11.5,
                color: "var(--accent, #ff0033)",
                fontWeight: 600,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                marginTop: 5,
              }}
            >
              {activeLyricText}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Fermer le mini-lecteur"
          style={{
            background: "rgba(255,255,255,0.1)",
            border: "none",
            color: "#fff",
            width: 26,
            height: 26,
            borderRadius: "50%",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <X size={14} />
        </button>
      </div>

      <div>
        <div
          onClick={(e) => {
            if (!dur) return;
            const r = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
            const sec = ratio * dur;
            if (onSeek) onSeek(sec);
            else audioEngine.seekTo(sec);
            setPos(sec);
          }}
          style={{
            height: 6,
            borderRadius: 999,
            background: "rgba(255,255,255,0.16)",
            cursor: dur ? "pointer" : "default",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              background: "var(--accent, #ff0033)",
              borderRadius: 999,
            }}
          />
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 10.5,
            color: "rgba(255,255,255,0.55)",
            marginTop: 4,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span>{formatTime(pos)}</span>
          <span>{formatTime(dur)}</span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 18 }}>
        <button
          type="button"
          onClick={onToggleLike}
          style={{
            background: "transparent",
            border: "none",
            color: liked ? "var(--accent, #ff0033)" : "rgba(255,255,255,0.7)",
            cursor: "pointer",
          }}
        >
          <Star size={16} fill={liked ? "currentColor" : "none"} />
        </button>
        <button
          type="button"
          onClick={onPrev}
          style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer" }}
        >
          <SkipBack size={20} fill="currentColor" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          style={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            border: "none",
            background: "#fff",
            color: "#111",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          {playback.playing ? (
            <Pause size={18} fill="currentColor" strokeWidth={0} />
          ) : (
            <Play size={18} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
          )}
        </button>
        <button
          type="button"
          onClick={onNext}
          style={{ background: "transparent", border: "none", color: "#fff", cursor: "pointer" }}
        >
          <SkipForward size={20} fill="currentColor" />
        </button>
      </div>
    </div>
  );
}

export function MiniPlayerPiP() {
  const {
    pipOpen,
    setPipOpen,
    currentTrack,
    playback,
    likedIds,
    togglePlay,
    prevTrack,
    nextTrack,
    toggleLike,
    getPlaybackTimeSec,
    seekPlayback,
    activeLyricText,
    accentColor,
    showToast,
  } = useApp();

  const [pipContainer, setPipContainer] = useState(null);
  const pipWinRef = useRef(null);
  const fallbackVideoRef = useRef(null);
  const fallbackTimerRef = useRef(0);
  const trackRef = useRef(currentTrack);
  trackRef.current = currentTrack;

  useEffect(() => {
    if (!pipOpen) {
      if (pipWinRef.current && !pipWinRef.current.closed) {
        try {
          pipWinRef.current.close();
        } catch {}
      }
      pipWinRef.current = null;
      setPipContainer(null);
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      }
      if (fallbackTimerRef.current) {
        clearInterval(fallbackTimerRef.current);
        fallbackTimerRef.current = 0;
      }
      return;
    }

    let cancelled = false;

    const openDocPip = async () => {
      if (window.documentPictureInPicture?.requestWindow) {
        try {
          const win = await window.documentPictureInPicture.requestWindow({
            width: 390,
            height: 190,
          });
          if (cancelled) {
            win.close();
            return;
          }
          win.document.title = currentTrack?.title || "YouTube Music — BitChord";
          win.document.documentElement.style.setProperty("--accent", accentColor || "#ff0033");
          win.document.body.style.margin = "0";
          win.document.body.style.overflow = "hidden";
          const mount = win.document.createElement("div");
          win.document.body.appendChild(mount);
          win.addEventListener("pagehide", () => {
            pipWinRef.current = null;
            setPipContainer(null);
            setPipOpen(false);
          });
          pipWinRef.current = win;
          setPipContainer(mount);
          return;
        } catch {
          // Fall back to Canvas + Video PiP
        }
      }

      // Fallback Canvas Video PiP
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 360;
        const ctx = canvas.getContext("2d");
        const stream = canvas.captureStream(10);
        const video = document.createElement("video");
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        fallbackVideoRef.current = video;

        const renderFrame = () => {
          if (!ctx) return;
          const tr = trackRef.current;
          ctx.fillStyle = "#121016";
          ctx.fillRect(0, 0, 640, 360);
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 26px sans-serif";
          ctx.fillText((tr?.title || "YouTube Music").slice(0, 34), 36, 150);
          ctx.fillStyle = "rgba(255,255,255,0.7)";
          ctx.font = "20px sans-serif";
          const art = formatArtists(tr?.artists);
          ctx.fillText(art.slice(0, 42), 36, 190);
        };
        renderFrame();
        fallbackTimerRef.current = setInterval(renderFrame, 500);
        await video.play();
        if (typeof video.requestPictureInPicture === "function") {
          await video.requestPictureInPicture();
        } else if (typeof video.webkitSetPresentationMode === "function") {
          video.webkitSetPresentationMode("picture-in-picture");
        } else {
          throw new Error("PiP unsupported");
        }
        video.addEventListener("leavepictureinpicture", () => {
          clearInterval(fallbackTimerRef.current);
          setPipOpen(false);
        });
        video.addEventListener("webkitpresentationmodechanged", () => {
          if (video.webkitPresentationMode !== "picture-in-picture") {
            clearInterval(fallbackTimerRef.current);
            setPipOpen(false);
          }
        });
      } catch {
        showToast("Mini-lecteur PiP indisponible dans cette fenêtre");
        setPipOpen(false);
      }
    };

    openDocPip();

    return () => {
      cancelled = true;
    };
  }, [pipOpen]);

  useEffect(() => {
    if (pipWinRef.current && !pipWinRef.current.closed) {
      pipWinRef.current.document.documentElement.style.setProperty(
        "--accent",
        accentColor || "#ff0033",
      );
    }
  }, [accentColor]);

  if (!pipContainer) return null;

  return createPortal(
    <PipContent
      currentTrack={currentTrack}
      playback={playback}
      liked={currentTrack ? likedIds.has(currentTrack.id) : false}
      activeLyricText={activeLyricText}
      getPlaybackTimeSec={getPlaybackTimeSec}
      onSeek={seekPlayback}
      onTogglePlay={togglePlay}
      onPrev={prevTrack}
      onNext={nextTrack}
      onToggleLike={() => currentTrack && toggleLike(currentTrack)}
      onClose={() => setPipOpen(false)}
    />,
    pipContainer,
  );
}
