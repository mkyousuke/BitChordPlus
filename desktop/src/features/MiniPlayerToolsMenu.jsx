import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, Moon, Settings, Sliders } from "lucide-react";
import { audioEngine } from "../core/audio-pro.js";
import { formatTime, useApp } from "../core/app-context.js";

const SLEEP_OPTIONS = [
  { mode: "off", label: "Off", minutes: 0 },
  { mode: "end_of_track", label: "Fin", minutes: 0 },
  { mode: "minutes", label: "15m", minutes: 15 },
  { mode: "minutes", label: "30m", minutes: 30 },
  { mode: "minutes", label: "45m", minutes: 45 },
  { mode: "minutes", label: "60m", minutes: 60 },
];

const MENU_WIDTH = 264;

export function MiniPlayerToolsMenu({ track, offlineIds, onDownloadOffline, eqOpen, onToggleEq }) {
  const { showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [timerState, setTimerState] = useState(() => audioEngine.getSleepTimerState());
  const [pos, setPos] = useState({ left: 16, bottom: 86 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const unsub = audioEngine.subscribePro((snap) => {
      setTimerState(snap.sleepTimer);
    });
    const id = setInterval(() => {
      setTimerState(audioEngine.getSleepTimerState());
    }, 1000);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);

  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.max(
      12,
      Math.min(
        window.innerWidth - MENU_WIDTH - 12,
        rect.left + rect.width / 2 - MENU_WIDTH / 2,
      ),
    );
    const bottom = Math.max(12, window.innerHeight - rect.top + 10);
    setPos({ left, bottom });
  }, []);

  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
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

  const timerActive = timerState.mode !== "off";
  const isOffline = Boolean(track && offlineIds?.has(track.id));
  const anyActive = Boolean(eqOpen || timerActive);

  const chooseTimer = (mode, minutes = 0) => {
    audioEngine.setSleepTimer({ mode, minutes });
    if (mode === "off") showToast("Minuteur de sommeil désactivé");
    else if (mode === "end_of_track") showToast("Arrêt programmé à la fin du titre");
    else showToast(`Minuteur réglé sur ${minutes} min`);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`bar-btn${anyActive ? " active" : ""}`}
        title="Réglages lecteur (Égaliseur, Minuterie, Téléchargement)"
        aria-label="Réglages lecteur"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
      >
        <Settings size={15} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="pro-popover pro-popover-portal"
            role="menu"
            style={{
              position: "fixed",
              left: pos.left,
              bottom: pos.bottom,
              right: "auto",
              width: MENU_WIDTH,
              padding: "10px",
              borderRadius: "16px",
              background: "rgba(24, 24, 28, 0.96)",
              border: "1px solid rgba(255, 255, 255, 0.09)",
              zIndex: 250,
            }}
          >
            <div className="pro-popover-title">Réglages</div>

            <button
              type="button"
              className="ctx-item"
              style={{
                justifyContent: "space-between",
                borderRadius: 10,
                color: eqOpen ? "var(--accent)" : undefined,
              }}
              onClick={() => {
                setOpen(false);
                onToggleEq?.();
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                <Sliders size={14} />
                Égaliseur
              </span>
              {eqOpen && <Check size={14} />}
            </button>

            {track && (
              <button
                type="button"
                className="ctx-item"
                style={{
                  justifyContent: "space-between",
                  borderRadius: 10,
                  color: isOffline ? "#1ED760" : undefined,
                }}
                onClick={() => {
                  setOpen(false);
                  onDownloadOffline?.(track);
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                  {isOffline ? <Check size={14} /> : <Download size={14} />}
                  {isOffline ? "Disponible hors-ligne" : "Télécharger hors-ligne"}
                </span>
              </button>
            )}

            <div className="ctx-sep" style={{ margin: "6px 0" }} />

            <div
              style={{
                padding: "4px 6px 2px",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: "rgba(255,255,255,0.86)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Moon size={14} />
                  Minuteur de veille
                </span>
                {timerState.mode === "minutes" && (
                  <span style={{ fontSize: 11.5, color: "#1ED760", fontVariantNumeric: "tabular-nums" }}>
                    {formatTime(timerState.remainingSec)}
                  </span>
                )}
                {timerState.mode === "end_of_track" && (
                  <span style={{ fontSize: 11.5, color: "#1ED760" }}>Fin du titre</span>
                )}
              </div>

              <div className="eq-presets-bar" style={{ marginBottom: 0 }}>
                {SLEEP_OPTIONS.map((opt) => {
                  const selected =
                    timerState.mode === opt.mode &&
                    (opt.mode !== "minutes" || timerState.minutes === opt.minutes);
                  return (
                    <button
                      key={`${opt.mode}-${opt.minutes}`}
                      type="button"
                      className={`eq-preset-btn${selected ? " active" : ""}`}
                      style={{ padding: "4px 8px", fontSize: 11.5 }}
                      onClick={() => chooseTimer(opt.mode, opt.minutes)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
