import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Disc3,
  Download,
  ExternalLink,
  Film,
  Image,
  Info,
  ListPlus,
  Maximize2,
  MessageSquareQuote,
  Minus,
  Moon,
  Plus,
  Radio,
  RotateCcw,
  Sliders,
  Sparkles,
  UserRound,
  Video,
} from "lucide-react";
import {
  artProxy,
  filterValidArtists,
  formatArtists,
  pickThumb,
  resolveAndOpenAlbum,
  resolveAndOpenArtist,
  useApp,
} from "../core/app-context.js";
import {
  closePlayerTrackMenu,
  getCachedMotionArtwork,
  hasCachedMotionArtwork,
  setCachedMotionArtwork,
  setPlayerCoverMode,
  usePlayerMediaStore,
} from "../core/player-media-store.js";
import { useSpotifyCanvas, useTrackVideo } from "./SpotifyCanvas.jsx";
import { useI18n } from "../core/i18n.js";
import { audioEngine } from "../core/audio-pro.js";

const SLEEP_OPTIONS = [
  { mode: "off", label: "Désactivé", minutes: 0 },
  { mode: "end_of_track", label: "Fin du titre", minutes: 0 },
  { mode: "minutes", label: "15 min", minutes: 15 },
  { mode: "minutes", label: "30 min", minutes: 30 },
  { mode: "minutes", label: "45 min", minutes: 45 },
  { mode: "minutes", label: "60 min", minutes: 60 },
];

/**
 * Shared BitChord Mobile Liquid Glass track menu used both by the normal/fullscreen
 * player three-dots button AND by right-clicking the bottom mini-player bar.
 */
export function PlayerTrackMenu() {
  const {
    currentTrack,
    settings,
    updateSettings,
    lyricsSources,
    selectedLyricsIdx,
    setSelectedLyricsIdx,
    startRadio,
    setPlaylistModalTracks,
    openTarget,
    openLyricsView,
    openFullscreenQueue,
    setCreditsTrack,
    setEqOpen,
    offlineIds,
    refreshOfflineList,
    downloadTrackOffline,
    showToast,
    isRemoteMirror,
    apiFetch,
  } = useApp();

  const { t: tr } = useI18n();
  const { coverMode, menu } = usePlayerMediaStore();
  const open = Boolean(menu && currentTrack);

  const [lyricsDropdownOpen, setLyricsDropdownOpen] = useState(false);
  const [timerDropdownOpen, setTimerDropdownOpen] = useState(false);
  const [timerState, setTimerState] = useState(() => audioEngine.getSleepTimerState());
  const [appleMotion, setAppleMotion] = useState(null);
  const [menuPos, setMenuPos] = useState({ left: 16, top: 16, maxHeight: 480 });
  const menuRef = useRef(null);

  useEffect(() => {
    const unsub = audioEngine.subscribePro((snap) => setTimerState(snap.sleepTimer));
    const id = window.setInterval(() => setTimerState(audioEngine.getSleepTimerState()), 1000);
    return () => {
      unsub();
      window.clearInterval(id);
    };
  }, []);

  const videoState = useTrackVideo(currentTrack, {
    active: Boolean(open && currentTrack && !isRemoteMirror),
    autoPlayVideos:
      settings?.preferSongOverVideo === false && settings?.autoPlayVideos !== false,
  });

  const canvasState = useSpotifyCanvas(currentTrack, {
    surface: "fullscreen",
    active: open,
  });

  useEffect(() => {
    setLyricsDropdownOpen(false);
    setTimerDropdownOpen(false);
  }, [open, currentTrack?.id]);

  useEffect(() => {
    const enabled = settings?.appleMotionArtwork !== false;
    if (!open || !enabled || !currentTrack?.title) {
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
  }, [open, settings?.appleMotionArtwork, currentTrack?.id, currentTrack?.title, currentTrack?.album?.name]);

  useLayoutEffect(() => {
    if (!open || !menu) return;
    const pad = 10;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const el = menuRef.current;
    const w = Math.min(vw - pad * 2, el?.offsetWidth || 276);
    const measuredH = el?.scrollHeight || 420;
    const maxHeight = Math.max(200, vh - pad * 2);
    const h = Math.min(measuredH, maxHeight);

    let left = menu.x;
    let top = menu.y;

    if (menu.anchorRect) {
      const r = menu.anchorRect;
      left = Math.min(r.right - w, vw - w - pad);
      const spaceAbove = r.top - pad - 8;
      const spaceBelow = vh - r.bottom - pad - 8;
      if (spaceAbove >= h || spaceAbove >= spaceBelow) {
        top = r.top - h - 8;
      } else {
        top = r.bottom + 8;
      }
    } else {
      if (left + w > vw - pad) left = left - w;
      if (top + h > vh - pad) top = top - h;
    }

    left = Math.max(pad, Math.min(vw - w - pad, left));
    top = Math.max(pad, Math.min(vh - h - pad, top));
    setMenuPos({ left, top, maxHeight });
  }, [open, menu, lyricsDropdownOpen, timerDropdownOpen, currentTrack?.id, coverMode, videoState.isVideoMode]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      closePlayerTrackMenu();
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") closePlayerTrackMenu();
    };
    const onScroll = (e) => {
      if (menuRef.current?.contains(e.target)) return;
      closePlayerTrackMenu();
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", closePlayerTrackMenu);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", closePlayerTrackMenu);
    };
  }, [open]);

  if (!open || !currentTrack) return null;

  const isVideo = Boolean(videoState.isVideoMode && videoState.hasVideo && videoState.videoId);
  const hasCanvas = Boolean(canvasState.hasCanvas && canvasState.mediaUrl);
  const hasMotion = Boolean(settings?.appleMotionArtwork !== false && appleMotion?.url);

  const effectiveMedia = isVideo
    ? "video"
    : coverMode === "static"
      ? "static"
      : coverMode === "canvas" && hasCanvas
        ? "canvas"
        : coverMode === "motion" && hasMotion
          ? "motion"
          : hasCanvas
            ? "canvas"
            : hasMotion
              ? "motion"
              : "static";

  const activeSource = lyricsSources?.[selectedLyricsIdx] || lyricsSources?.[0] || null;
  const coverThumb = artProxy(pickThumb(currentTrack.thumbs, 140));
  const artistsList = filterValidArtists(currentTrack.artists);
  const firstArtist = artistsList[0] || null;

  const syncBadge = (src) => {
    if (!src) return "";
    if (src.sync === "word" || src.sync === "syllable") return tr("lyrics_sync_word");
    if (src.sync === "line") return tr("lyrics_sync_line");
    return tr("lyrics_sync_text");
  };

  const openLyricsDrawer = () => {
    if (openLyricsView) openLyricsView();
    else if (openFullscreenQueue) openFullscreenQueue();
  };

  return createPortal(
    <div
      ref={menuRef}
      className="ctx-menu ctx-menu--mobile-glass"
      role="menu"
      style={{
        position: "fixed",
        left: menuPos.left,
        top: menuPos.top,
        maxHeight: menuPos.maxHeight,
        overflowY: "auto",
      }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="ctx-track-head">
        {coverThumb ? (
          <img className="ctx-track-thumb" src={coverThumb} alt="" />
        ) : (
          <div className="ctx-track-thumb ctx-track-thumb--empty" />
        )}
        <div className="ctx-track-meta">
          <div className="ctx-track-title">{currentTrack.title}</div>
          <div className="ctx-track-sub">{formatArtists(currentTrack.artists) || "BitChord+"}</div>
        </div>
      </div>

      <div className="ctx-sep" />

      {(videoState.hasVideo || isVideo) && !isRemoteMirror && (
        <>
          <button
            type="button"
            className="ctx-item"
            style={{
              justifyContent: "space-between",
              color: isVideo ? "var(--accent)" : undefined,
              fontWeight: isVideo ? 600 : 500,
            }}
            onClick={() => {
              videoState.toggleVideoMode();
              closePlayerTrackMenu();
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 11 }}>
              <Video size={15} />
              {isVideo ? tr("menu_switch_to_audio") : tr("menu_switch_to_video")}
            </span>
          </button>
        </>
      )}

      {!isVideo && (hasCanvas || hasMotion) && (
        <>
          {effectiveMedia !== "static" && (
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setPlayerCoverMode("static");
                closePlayerTrackMenu();
              }}
            >
              <Image size={15} />
              {tr("menu_switch_to_static_cover")}
            </button>
          )}
          {hasCanvas && effectiveMedia !== "canvas" && (
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setPlayerCoverMode("canvas");
                closePlayerTrackMenu();
              }}
            >
              <Film size={15} />
              {tr("menu_switch_to_canvas")}
            </button>
          )}
          {hasMotion && effectiveMedia !== "motion" && (
            <button
              type="button"
              className="ctx-item"
              onClick={() => {
                setPlayerCoverMode("motion");
                closePlayerTrackMenu();
              }}
            >
              <Sparkles size={15} />
              {tr("menu_switch_to_motion_cover")}
            </button>
          )}
        </>
      )}

      <div className="ctx-sep" />

      {Array.isArray(lyricsSources) && lyricsSources.length > 0 && (
        <>
          <button
            type="button"
            className={`ctx-item ctx-dropdown-trigger${lyricsDropdownOpen ? " is-open" : ""}`}
            aria-expanded={lyricsDropdownOpen}
            onClick={() => setLyricsDropdownOpen((v) => !v)}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 11, minWidth: 0 }}>
              <MessageSquareQuote size={15} style={{ flexShrink: 0 }} />
              <span className="ctx-item-label-trunc">
                {tr("lyrics_source_label")} · {activeSource?.provider || "Auto"}
              </span>
            </span>
            {lyricsDropdownOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>

          {lyricsDropdownOpen && (
            <div className="ctx-dropdown-panel" role="group" aria-label={tr("lyrics_source_label")}>
              {lyricsSources.map((src, idx) => {
                const active = idx === selectedLyricsIdx;
                return (
                  <button
                    key={`${src.providerKey || src.provider}-${idx}`}
                    type="button"
                    className={`ctx-dropdown-option${active ? " active" : ""}`}
                    onClick={() => {
                      setSelectedLyricsIdx(idx);
                      setLyricsDropdownOpen(false);
                      openLyricsDrawer();
                      closePlayerTrackMenu();
                    }}
                  >
                    <span className="ctx-dropdown-opt-name">
                      {active && <Check size={13} />}
                      <span>{src.provider}</span>
                    </span>
                    <span className="ctx-item-badge">{syncBadge(src)}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="ctx-sep" />
        </>
      )}

      <div className="ctx-offset-row">
        <span>{tr("lyrics_offset_label")}</span>
        <div className="ctx-offset-controls">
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
          <span className="ctx-offset-val">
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
              title={tr("reset")}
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
          closePlayerTrackMenu();
        }}
      >
        <Radio size={15} />
        {tr("menu_start_radio")}
      </button>

      <button
        type="button"
        className="ctx-item"
        onClick={() => {
          setPlaylistModalTracks([currentTrack]);
          closePlayerTrackMenu();
        }}
      >
        <ListPlus size={15} />
        {tr("menu_add_to_playlist")}
      </button>

      {(firstArtist?.id || firstArtist?.name) && (
        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            closePlayerTrackMenu();
            resolveAndOpenArtist({ artist: firstArtist, openTarget, apiFetch, showToast });
          }}
        >
          <UserRound size={15} />
          {tr("menu_view_artist")}
        </button>
      )}

      {(currentTrack.album?.id || currentTrack.album?.name || currentTrack.id) && (
        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            closePlayerTrackMenu();
            resolveAndOpenAlbum({ track: currentTrack, openTarget, apiFetch, showToast });
          }}
        >
          <Disc3 size={15} />
          {tr("menu_view_album")}
        </button>
      )}

      <button
        type="button"
        className="ctx-item"
        onClick={() => {
          setCreditsTrack?.(currentTrack);
          closePlayerTrackMenu();
        }}
      >
        <Info size={15} />
        {tr("menu_track_credits")}
      </button>

      {setEqOpen && (
        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            setEqOpen((v) => !v);
            closePlayerTrackMenu();
          }}
        >
          <Sliders size={15} />
          {tr("menu_equalizer")}
        </button>
      )}

      <button
        type="button"
        className="ctx-item"
        onClick={async () => {
          if (offlineIds?.has(currentTrack.id)) {
            await fetch(`/api/offline/${encodeURIComponent(currentTrack.id)}`, {
              method: "DELETE",
            }).catch(() => {});
            refreshOfflineList?.();
            showToast?.(tr("toast_offline_removed"));
          } else {
            downloadTrackOffline?.(currentTrack);
          }
          closePlayerTrackMenu();
        }}
      >
        <Download size={15} />
        {offlineIds?.has(currentTrack.id) ? tr("menu_remove_offline") : tr("menu_download_offline")}
      </button>

      <button
        type="button"
        className={`ctx-item ctx-dropdown-trigger${timerDropdownOpen ? " is-open" : ""}`}
        aria-expanded={timerDropdownOpen}
        onClick={() => setTimerDropdownOpen((v) => !v)}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 11, minWidth: 0 }}>
          <Moon size={15} style={{ flexShrink: 0, color: timerState.mode !== "off" ? "var(--accent)" : undefined }} />
          <span className="ctx-item-label-trunc">Minuteur de veille</span>
        </span>
        {timerState.mode !== "off" ? (
          <span className="ctx-item-badge" style={{ color: "var(--accent)" }}>
            {timerState.mode === "end_of_track" ? "Fin" : `${Math.ceil((timerState.remainingSec || 0) / 60)} min`}
          </span>
        ) : timerDropdownOpen ? (
          <ChevronDown size={14} />
        ) : (
          <ChevronRight size={14} />
        )}
      </button>

      {timerDropdownOpen && (
        <div className="ctx-dropdown-panel" role="group" aria-label="Minuteur de veille">
          {SLEEP_OPTIONS.map((opt) => {
            const active = timerState.mode === opt.mode && (opt.mode !== "minutes" || timerState.minutes === opt.minutes);
            return (
              <button
                key={`${opt.mode}-${opt.minutes}`}
                type="button"
                className={`ctx-dropdown-option${active ? " active" : ""}`}
                onClick={() => {
                  audioEngine.setSleepTimer({ mode: opt.mode, minutes: opt.minutes });
                  showToast?.(
                    opt.mode === "off"
                      ? "Minuteur de veille désactivé"
                      : opt.mode === "end_of_track"
                        ? "Arrêt à la fin du titre"
                        : `Minuteur réglé sur ${opt.minutes} min`,
                  );
                  setTimerDropdownOpen(false);
                  closePlayerTrackMenu();
                }}
              >
                <span className="ctx-dropdown-opt-name">
                  {active && <Check size={13} />}
                  <span>{opt.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {openFullscreenQueue && (
        <button
          type="button"
          className="ctx-item"
          onClick={() => {
            openFullscreenQueue();
            closePlayerTrackMenu();
          }}
        >
          <Maximize2 size={15} />
          {tr("menu_open_player")}
        </button>
      )}

      <button
        type="button"
        className="ctx-item"
        onClick={() => {
          window.open(
            `https://music.youtube.com/watch?v=${encodeURIComponent(currentTrack.id)}`,
            "_blank",
            "noopener",
          );
          closePlayerTrackMenu();
        }}
      >
        <ExternalLink size={15} />
        {tr("menu_open_ytm")}
      </button>
    </div>,
    document.body,
  );
}
